/**
 * SUTRA Zero-Knowledge E2EE Sync Relay — Cloudflare Workers + D1 ($0/mo Free Tier)
 *
 * Implements the exact wire protocol of `crates/sutra-server` (`sutra-protocol` v1):
 *   - GET  /health
 *   - POST /v1/auth/register
 *   - POST /v1/auth/login
 *   - GET  /v1/vault/header
 *   - PUT  /v1/vault/header
 *   - POST /v1/sync/push
 *   - GET  /v1/sync/pull?after_seq=0&limit=200
 *   - GET  /v1/sync/ws (returns 501 so clients seamlessly use background HTTP polling)
 *
 * Zero runtime dependencies — uses only native WebCrypto and Cloudflare D1.
 */

export interface Env {
  DB: D1Database;
}

const PROTOCOL_VERSION = 1;
const SERVICE_VERSION = '0.1.0';
const PBKDF2_ITERATIONS = 100_000;
const MAX_PASSWORD_CHARS = 512;
const MAX_VAULT_HEADER_LEN = 16_384;
const MAX_ENVELOPES_PER_PUSH = 500;
const MIN_CIPHERTEXT_BYTES = 16;
const MAX_CIPHERTEXT_BYTES = 1_048_576;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DUMMY_PBKDF2_HASH =
  'pbkdf2_sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

interface AuthRequestBody {
  account_handle?: unknown;
  password?: unknown;
  device_name?: unknown;
}

interface VaultHeaderBody {
  vault_header_json?: unknown;
}

interface WireEncryptedEnvelope {
  op_id: string;
  record_id: string;
  device_id: string;
  hlc_ms: number;
  hlc_counter: number;
  nonce: number[];
  ciphertext: number[];
}

interface SyncPushBody {
  envelopes?: unknown;
}

interface AuthedDevice {
  accountId: string;
  deviceId: string;
}

const CORS_HEADERS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function apiError(status: number, error: string): Response {
  return jsonResponse({ error }, status);
}

/** Encodes arbitrary Uint8Array to base64 safely without spreading large arrays onto the call stack. */
export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/** Decodes a base64 string into a Uint8Array. */
export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/** Generates a time-ordered UUIDv7 string matching Rust `uuid::Uuid::now_v7()`. */
export function generateUuidV7(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const now = BigInt(Date.now());
  bytes[0] = Number((now >> 40n) & 0xffn);
  bytes[1] = Number((now >> 32n) & 0xffn);
  bytes[2] = Number((now >> 24n) & 0xffn);
  bytes[3] = Number((now >> 16n) & 0xffn);
  bytes[4] = Number((now >> 8n) & 0xffn);
  bytes[5] = Number(now & 0xffn);
  // Version 7
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  // RFC 4122 variant
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateAccessToken(): string {
  const raw = new Uint8Array(32);
  crypto.getRandomValues(raw);
  const urlSafe = bytesToBase64(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `sutra_${urlSafe}`;
}

function extractVaultId(vaultHeaderJson: string): string | null {
  try {
    const parsed = JSON.parse(vaultHeaderJson) as Record<string, unknown>;
    if (typeof parsed?.vault_id === 'string' && parsed.vault_id.trim().length > 0) {
      return parsed.vault_id.trim();
    }
    return null;
  } catch {
    return null;
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function derivePbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    baseKey,
    256,
  );
  return new Uint8Array(bits);
}

async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const derived = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(derived)}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 500_000) return false;
  const salt = base64ToBytes(parts[2]);
  const expected = base64ToBytes(parts[3]);
  const actual = await derivePbkdf2(password, salt, iterations);
  return constantTimeEqual(actual, expected);
}

function normalizeHandle(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (clean.length < 3 || clean.length > 96) return null;
  return clean;
}

function normalizeDeviceName(raw: unknown): string {
  if (typeof raw !== 'string') return 'SUTRA Device';
  const clean = raw.trim();
  return clean.length === 0 ? 'SUTRA Device' : clean.slice(0, 64);
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

async function authenticateRequest(request: Request, env: Env): Promise<AuthedDevice | Response> {
  const auth = request.headers.get('authorization');
  if (!auth) {
    return apiError(401, 'missing Authorization header');
  }
  if (!auth.startsWith('Bearer ')) {
    return apiError(401, 'expected Bearer token');
  }
  const token = auth.slice('Bearer '.length).trim();
  if (!token) {
    return apiError(401, 'invalid or expired token');
  }

  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    'SELECT account_id, id FROM devices WHERE token_hash = ?1',
  )
    .bind(tokenHash)
    .first<{ account_id: string; id: string }>();

  if (!row) {
    return apiError(401, 'invalid or expired token');
  }

  return { accountId: row.account_id, deviceId: row.id };
}

function isValidByteArray(val: unknown, exactLength?: number): val is number[] {
  if (!Array.isArray(val)) return false;
  if (exactLength !== undefined && val.length !== exactLength) return false;
  for (let i = 0; i < val.length; i += 1) {
    const n = val[i];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 255) {
      return false;
    }
  }
  return true;
}

function validateEnvelope(raw: unknown): WireEncryptedEnvelope | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.op_id !== 'string' ||
    !UUID_RE.test(obj.op_id) ||
    typeof obj.record_id !== 'string' ||
    !UUID_RE.test(obj.record_id) ||
    typeof obj.device_id !== 'string' ||
    !UUID_RE.test(obj.device_id) ||
    typeof obj.hlc_ms !== 'number' ||
    !Number.isSafeInteger(obj.hlc_ms) ||
    typeof obj.hlc_counter !== 'number' ||
    !Number.isInteger(obj.hlc_counter) ||
    obj.hlc_counter < 0 ||
    obj.hlc_counter > 0xffff_ffff ||
    !isValidByteArray(obj.nonce, 24) ||
    !isValidByteArray(obj.ciphertext) ||
    obj.ciphertext.length < MIN_CIPHERTEXT_BYTES ||
    obj.ciphertext.length > MAX_CIPHERTEXT_BYTES
  ) {
    return null;
  }
  return {
    op_id: obj.op_id,
    record_id: obj.record_id,
    device_id: obj.device_id,
    hlc_ms: obj.hlc_ms,
    hlc_counter: obj.hlc_counter,
    nonce: obj.nonce,
    ciphertext: obj.ciphertext,
  };
}

async function handleRegister(request: Request, env: Env): Promise<Response> {
  const body = await readJson<AuthRequestBody>(request);
  if (!body) return apiError(400, 'invalid JSON request body');

  const handle = normalizeHandle(body.account_handle);
  if (!handle) {
    return apiError(400, 'account handle must be between 3 and 96 characters');
  }
  if (typeof body.password !== 'string') {
    return apiError(400, `account password must be between 8 and ${MAX_PASSWORD_CHARS} characters`);
  }
  const pwChars = [...body.password].length;
  if (pwChars < 8 || pwChars > MAX_PASSWORD_CHARS) {
    return apiError(400, `account password must be between 8 and ${MAX_PASSWORD_CHARS} characters`);
  }

  const existing = await env.DB.prepare('SELECT id FROM accounts WHERE handle = ?1')
    .bind(handle)
    .first<{ id: string }>();
  if (existing) {
    return apiError(409, 'an account with that handle already exists');
  }

  const accountId = generateUuidV7();
  const deviceId = generateUuidV7();
  const accessToken = generateAccessToken();
  const [passwordHash, tokenHash] = await Promise.all([
    hashPassword(body.password),
    sha256Hex(accessToken),
  ]);
  const deviceName = normalizeDeviceName(body.device_name);
  const now = new Date().toISOString();

  try {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO accounts (id, handle, password_hash, vault_header_json, created_at)
         VALUES (?1, ?2, ?3, NULL, ?4)`,
      ).bind(accountId, handle, passwordHash, now),
      env.DB.prepare(
        `INSERT INTO devices (id, account_id, device_name, token_hash, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)`,
      ).bind(deviceId, accountId, deviceName, tokenHash, now),
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('UNIQUE')) {
      return apiError(409, 'an account with that handle already exists');
    }
    return apiError(500, `failed to create account: ${msg}`);
  }

  return jsonResponse({
    account_id: accountId,
    account_handle: handle,
    device_id: deviceId,
    access_token: accessToken,
    has_vault_header: false,
  });
}

async function handleLogin(request: Request, env: Env): Promise<Response> {
  const body = await readJson<AuthRequestBody>(request);
  if (!body) return apiError(400, 'invalid JSON request body');

  const handle = normalizeHandle(body.account_handle);
  if (!handle) {
    return apiError(400, 'account handle must be between 3 and 96 characters');
  }
  if (typeof body.password !== 'string' || [...body.password].length > MAX_PASSWORD_CHARS) {
    return apiError(401, 'invalid handle or password');
  }

  const account = await env.DB.prepare(
    'SELECT id, password_hash, vault_header_json FROM accounts WHERE handle = ?1',
  )
    .bind(handle)
    .first<{ id: string; password_hash: string; vault_header_json: string | null }>();

  if (!account) {
    await verifyPassword(body.password, DUMMY_PBKDF2_HASH);
    return apiError(401, 'invalid handle or password');
  }

  const valid = await verifyPassword(body.password, account.password_hash);
  if (!valid) {
    return apiError(401, 'invalid handle or password');
  }

  const deviceId = generateUuidV7();
  const accessToken = generateAccessToken();
  const tokenHash = await sha256Hex(accessToken);
  const deviceName = normalizeDeviceName(body.device_name);
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO devices (id, account_id, device_name, token_hash, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5)`,
  )
    .bind(deviceId, account.id, deviceName, tokenHash, now)
    .run();

  return jsonResponse({
    account_id: account.id,
    account_handle: handle,
    device_id: deviceId,
    access_token: accessToken,
    has_vault_header: account.vault_header_json !== null,
  });
}

async function handleGetVaultHeader(request: Request, env: Env): Promise<Response> {
  const auth = await authenticateRequest(request, env);
  if (auth instanceof Response) return auth;

  const row = await env.DB.prepare('SELECT vault_header_json FROM accounts WHERE id = ?1')
    .bind(auth.accountId)
    .first<{ vault_header_json: string | null }>();

  return jsonResponse({
    vault_header_json: row?.vault_header_json ?? null,
  });
}

async function handlePutVaultHeader(request: Request, env: Env): Promise<Response> {
  const auth = await authenticateRequest(request, env);
  if (auth instanceof Response) return auth;

  const body = await readJson<VaultHeaderBody>(request);
  if (!body || typeof body.vault_header_json !== 'string') {
    return apiError(400, 'invalid vault header payload');
  }

  const vh = body.vault_header_json;
  if (vh.trim().length === 0 || vh.length > MAX_VAULT_HEADER_LEN) {
    return apiError(400, 'invalid vault header size');
  }
  const incomingVaultId = extractVaultId(vh);
  if (!incomingVaultId) {
    return apiError(400, 'vault_header_json must be valid JSON containing vault_id');
  }

  const existing = await env.DB.prepare('SELECT vault_header_json FROM accounts WHERE id = ?1')
    .bind(auth.accountId)
    .first<{ vault_header_json: string | null }>();
  if (existing?.vault_header_json) {
    const existingVaultId = extractVaultId(existing.vault_header_json);
    if (existingVaultId && existingVaultId !== incomingVaultId) {
      return apiError(409, 'vault header already initialized with a different vault_id');
    }
  }

  await env.DB.prepare('UPDATE accounts SET vault_header_json = ?1 WHERE id = ?2')
    .bind(vh, auth.accountId)
    .run();

  return jsonResponse({
    vault_header_json: vh,
  });
}

async function handleSyncPush(request: Request, env: Env): Promise<Response> {
  const auth = await authenticateRequest(request, env);
  if (auth instanceof Response) return auth;

  const body = await readJson<SyncPushBody>(request);
  if (!body || !Array.isArray(body.envelopes)) {
    return apiError(400, 'expected envelopes array');
  }
  if (body.envelopes.length > MAX_ENVELOPES_PER_PUSH) {
    return apiError(400, `too many envelopes in a single push (max ${MAX_ENVELOPES_PER_PUSH})`);
  }

  const validated: WireEncryptedEnvelope[] = [];
  for (const item of body.envelopes) {
    const parsed = validateEnvelope(item);
    if (!parsed) {
      return apiError(400, 'malformed encrypted envelope in push request');
    }
    if (parsed.device_id !== auth.deviceId) {
      return apiError(403, 'envelope device_id does not match authenticated device');
    }
    validated.push(parsed);
  }

  const now = new Date().toISOString();
  if (validated.length > 0) {
    const insertStmt = env.DB.prepare(
      `INSERT OR IGNORE INTO envelopes (
         account_id, op_id, record_id, device_id, hlc_ms, hlc_counter,
         nonce_b64, ciphertext_b64, created_at
       ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
    );
    await env.DB.batch(
      validated.map((e) =>
        insertStmt.bind(
          auth.accountId,
          e.op_id,
          e.record_id,
          e.device_id,
          e.hlc_ms,
          e.hlc_counter,
          bytesToBase64(new Uint8Array(e.nonce)),
          bytesToBase64(new Uint8Array(e.ciphertext)),
          now,
        ),
      ),
    );
  }

  const latestRow = await env.DB.prepare(
    'SELECT COALESCE(MAX(seq), 0) AS latest_seq FROM envelopes WHERE account_id = ?1',
  )
    .bind(auth.accountId)
    .first<{ latest_seq: number }>();

  return jsonResponse({
    accepted_op_ids: validated.map((e) => e.op_id),
    latest_seq: Number(latestRow?.latest_seq ?? 0),
  });
}

interface EnvelopeDbRow {
  seq: number;
  op_id: string;
  record_id: string;
  device_id: string;
  hlc_ms: number;
  hlc_counter: number;
  nonce_b64: string;
  ciphertext_b64: string;
}

async function handleSyncPull(request: Request, url: URL, env: Env): Promise<Response> {
  const auth = await authenticateRequest(request, env);
  if (auth instanceof Response) return auth;

  const afterSeqRaw = Number.parseInt(url.searchParams.get('after_seq') ?? '0', 10);
  const afterSeq = Number.isFinite(afterSeqRaw) && afterSeqRaw >= 0 ? afterSeqRaw : 0;

  const limitRaw = Number.parseInt(url.searchParams.get('limit') ?? '200', 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(500, Math.max(1, limitRaw)) : 200;

  const { results } = await env.DB.prepare(
    `SELECT seq, op_id, record_id, device_id, hlc_ms, hlc_counter, nonce_b64, ciphertext_b64
     FROM envelopes
     WHERE account_id = ?1 AND seq > ?2
     ORDER BY seq ASC
     LIMIT ?3`,
  )
    .bind(auth.accountId, afterSeq, limit + 1)
    .all<EnvelopeDbRow>();

  const rows = results ?? [];
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  const envelopes = page.map((r) => ({
    seq: Number(r.seq),
    envelope: {
      op_id: r.op_id,
      record_id: r.record_id,
      device_id: r.device_id,
      hlc_ms: Number(r.hlc_ms),
      hlc_counter: Number(r.hlc_counter),
      nonce: Array.from(base64ToBytes(r.nonce_b64)),
      ciphertext: Array.from(base64ToBytes(r.ciphertext_b64)),
    },
  }));

  const latestRow = await env.DB.prepare(
    'SELECT COALESCE(MAX(seq), 0) AS latest_seq FROM envelopes WHERE account_id = ?1',
  )
    .bind(auth.accountId)
    .first<{ latest_seq: number }>();

  return jsonResponse({
    envelopes,
    latest_seq: Number(latestRow?.latest_seq ?? 0),
    has_more: hasMore,
  });
}

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (request.method === 'GET' && path === '/health') {
    return jsonResponse({
      service: 'sutra-sync-worker',
      version: SERVICE_VERSION,
      protocol_version: PROTOCOL_VERSION,
      status: 'ok',
    });
  }

  if (request.method === 'POST' && path === '/v1/auth/register') {
    return handleRegister(request, env);
  }

  if (request.method === 'POST' && path === '/v1/auth/login') {
    return handleLogin(request, env);
  }

  if (path === '/v1/vault/header') {
    if (request.method === 'GET') return handleGetVaultHeader(request, env);
    if (request.method === 'PUT') return handlePutVaultHeader(request, env);
  }

  if (request.method === 'POST' && path === '/v1/sync/push') {
    return handleSyncPush(request, env);
  }

  if (request.method === 'GET' && path === '/v1/sync/pull') {
    return handleSyncPull(request, url, env);
  }

  if (request.method === 'GET' && path === '/v1/sync/ws') {
    return apiError(501, 'realtime WebSocket disabled on free serverless worker; use polling');
  }

  return apiError(404, 'not found');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handleRequest(request, env);
    } catch {
      return apiError(500, 'internal server error');
    }
  },
};
