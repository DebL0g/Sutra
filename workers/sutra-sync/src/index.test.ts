import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64, generateUuidV7, handleRequest, type Env } from './index';

interface AccountRow {
  id: string;
  handle: string;
  password_hash: string;
  vault_header_json: string | null;
  created_at: string;
}

interface DeviceRow {
  id: string;
  account_id: string;
  device_name: string;
  token_hash: string;
  created_at: string;
}

interface EnvelopeRow {
  seq: number;
  account_id: string;
  op_id: string;
  record_id: string;
  device_id: string;
  hlc_ms: number;
  hlc_counter: number;
  nonce_b64: string;
  ciphertext_b64: string;
  created_at: string;
}

/** Lightweight in-memory mock implementing the subset of D1Database used by `sutra-sync`. */
function createMockD1(): D1Database {
  const accounts: AccountRow[] = [];
  const devices: DeviceRow[] = [];
  const envelopes: EnvelopeRow[] = [];
  let nextSeq = 1;

  function executeSql(sql: string, params: unknown[]) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.startsWith('SELECT id FROM accounts WHERE handle = ?1')) {
      const row = accounts.find((a) => a.handle === params[0]);
      return { results: row ? [{ id: row.id }] : [] };
    }
    if (q.startsWith('SELECT id, password_hash, vault_header_json FROM accounts WHERE handle = ?1')) {
      const row = accounts.find((a) => a.handle === params[0]);
      return {
        results: row
          ? [{ id: row.id, password_hash: row.password_hash, vault_header_json: row.vault_header_json }]
          : [],
      };
    }
    if (q.startsWith('SELECT vault_header_json FROM accounts WHERE id = ?1')) {
      const row = accounts.find((a) => a.id === params[0]);
      return { results: row ? [{ vault_header_json: row.vault_header_json }] : [] };
    }
    if (q.startsWith('INSERT INTO accounts')) {
      const handle = String(params[1]);
      if (accounts.some((a) => a.handle === handle)) {
        throw new Error('UNIQUE constraint failed: accounts.handle');
      }
      accounts.push({
        id: String(params[0]),
        handle,
        password_hash: String(params[2]),
        vault_header_json: null,
        created_at: String(params[3]),
      });
      return { results: [] };
    }
    if (q.startsWith('UPDATE accounts SET vault_header_json = ?1 WHERE id = ?2')) {
      const row = accounts.find((a) => a.id === params[1]);
      if (row) row.vault_header_json = String(params[0]);
      return { results: [] };
    }
    if (q.startsWith('INSERT INTO devices')) {
      devices.push({
        id: String(params[0]),
        account_id: String(params[1]),
        device_name: String(params[2]),
        token_hash: String(params[3]),
        created_at: String(params[4]),
      });
      return { results: [] };
    }
    if (q.startsWith('SELECT account_id, id FROM devices WHERE token_hash = ?1')) {
      const row = devices.find((d) => d.token_hash === params[0]);
      return { results: row ? [{ account_id: row.account_id, id: row.id }] : [] };
    }
    if (q.startsWith('INSERT OR IGNORE INTO envelopes')) {
      const accountId = String(params[0]);
      const opId = String(params[1]);
      if (!envelopes.some((e) => e.account_id === accountId && e.op_id === opId)) {
        envelopes.push({
          seq: nextSeq++,
          account_id: accountId,
          op_id: opId,
          record_id: String(params[2]),
          device_id: String(params[3]),
          hlc_ms: Number(params[4]),
          hlc_counter: Number(params[5]),
          nonce_b64: String(params[6]),
          ciphertext_b64: String(params[7]),
          created_at: String(params[8]),
        });
      }
      return { results: [] };
    }
    if (q.startsWith('SELECT COALESCE(MAX(seq), 0) AS latest_seq FROM envelopes WHERE account_id = ?1')) {
      const accountId = String(params[0]);
      const max = envelopes
        .filter((e) => e.account_id === accountId)
        .reduce((acc, e) => Math.max(acc, e.seq), 0);
      return { results: [{ latest_seq: max }] };
    }
    if (q.startsWith('SELECT seq, op_id, record_id, device_id, hlc_ms, hlc_counter, nonce_b64, ciphertext_b64 FROM envelopes')) {
      const accountId = String(params[0]);
      const afterSeq = Number(params[1]);
      const limit = Number(params[2]);
      const matching = envelopes
        .filter((e) => e.account_id === accountId && e.seq > afterSeq)
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit);
      return { results: matching };
    }

    throw new Error(`Unhandled mock SQL: ${q}`);
  }

  function makeStatement(sql: string, bound: unknown[] = []) {
    return {
      _sql: sql,
      _bound: bound,
      bind(...args: unknown[]) {
        return makeStatement(sql, args);
      },
      async first<T>() {
        const res = executeSql(sql, bound);
        return (res.results[0] as T | undefined) ?? null;
      },
      async all<T>() {
        const res = executeSql(sql, bound);
        return { results: res.results as T[], success: true, meta: {} };
      },
      async run() {
        executeSql(sql, bound);
        return { results: [], success: true, meta: {} };
      },
    };
  }

  return {
    prepare(sql: string) {
      return makeStatement(sql);
    },
    async batch(stmts: Array<{ _sql: string; _bound: unknown[] }>) {
      return stmts.map((s) => {
        const res = executeSql(s._sql, s._bound);
        return { results: res.results, success: true, meta: {} };
      });
    },
  } as unknown as D1Database;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function req<T = any>(
  env: Env,
  method: string,
  path: string,
  options?: { token?: string; body?: unknown },
): Promise<{ status: number; json: T }> {
  const headers: Record<string, string> = {};
  if (options?.token) headers.authorization = `Bearer ${options.token}`;
  if (options?.body !== undefined) headers['content-type'] = 'application/json';
  const res = await handleRequest(
    new Request(`https://sutra-sync.example.workers.dev${path}`, {
      method,
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    }),
    env,
  );
  const json = (res.status === 204 ? null : await res.json()) as T;
  return { status: res.status, json };
}

describe('sutra-sync Cloudflare Worker', () => {
  it('returns /health matching sutra-protocol v1', async () => {
    const env: Env = { DB: createMockD1() };
    const { status, json } = await req(env, 'GET', '/health');
    expect(status).toBe(200);
    expect(json).toMatchObject({
      service: 'sutra-sync-worker',
      protocol_version: 1,
      status: 'ok',
    });
  });

  it('roundtrips base64 safely even for large binary payloads', () => {
    const payload = new Uint8Array(96_000);
    for (let i = 0; i < payload.length; i += 1) {
      payload[i] = i % 251;
    }
    const encoded = bytesToBase64(payload);
    const decoded = base64ToBytes(encoded);
    expect(decoded.length).toBe(payload.length);
    expect(decoded[0]).toBe(0);
    expect(decoded[95_999]).toBe(95_999 % 251);
  });

  it('syncs encrypted envelopes and vault header between two devices', async () => {
    const env: Env = { DB: createMockD1() };

    // 1. Register Device A (Desktop)
    const reg = await req(env, 'POST', '/v1/auth/register', {
      body: {
        account_handle: 'Deb@Sutra.ink',
        password: 'super-secret-password',
        device_name: 'Windows Desktop',
      },
    });
    expect(reg.status).toBe(200);
    expect(reg.json.account_handle).toBe('deb@sutra.ink');
    expect(reg.json.has_vault_header).toBe(false);
    expect(reg.json.access_token).toMatch(/^sutra_/);

    // Duplicate handle rejected with 409
    const dup = await req(env, 'POST', '/v1/auth/register', {
      body: {
        account_handle: 'deb@sutra.ink',
        password: 'another-password',
        device_name: 'Duplicate',
      },
    });
    expect(dup.status).toBe(409);

    // 2. Upload wrapped VaultHeader
    const vh = await req(env, 'PUT', '/v1/vault/header', {
      token: reg.json.access_token,
      body: {
        vault_header_json:
          '{"version":1,"vault_id":"01950000-0000-7000-8000-000000000001","wrapped":"opaque"}',
      },
    });
    expect(vh.status).toBe(200);
    expect(vh.json.vault_header_json).toContain('01950000-0000-7000-8000-000000000001');

    // Overwriting with a different vault_id must fail with 409
    const vhConflict = await req(env, 'PUT', '/v1/vault/header', {
      token: reg.json.access_token,
      body: {
        vault_header_json:
          '{"version":1,"vault_id":"01950000-0000-7000-8000-000000000002","wrapped":"other"}',
      },
    });
    expect(vhConflict.status).toBe(409);

    // 3. Push two encrypted envelopes
    const op1 = generateUuidV7();
    const op2 = generateUuidV7();
    const ct1 = [10, 20, 30, 40, 50, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12];
    const ct2 = [99, 88, 77, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
    const push = await req(env, 'POST', '/v1/sync/push', {
      token: reg.json.access_token,
      body: {
        envelopes: [
          {
            op_id: op1,
            record_id: generateUuidV7(),
            device_id: reg.json.device_id,
            hlc_ms: 1_766_600_000_001,
            hlc_counter: 0,
            nonce: Array(24).fill(7),
            ciphertext: ct1,
          },
          {
            op_id: op2,
            record_id: generateUuidV7(),
            device_id: reg.json.device_id,
            hlc_ms: 1_766_600_000_002,
            hlc_counter: 1,
            nonce: Array(24).fill(9),
            ciphertext: ct2,
          },
        ],
      },
    });
    expect(push.status).toBe(200);
    expect(push.json.accepted_op_ids).toEqual([op1, op2]);
    expect(push.json.latest_seq).toBe(2);

    // 4. Device B (Android) logs in — wrong password fails, right password succeeds
    const badLogin = await req(env, 'POST', '/v1/auth/login', {
      body: {
        account_handle: 'deb@sutra.ink',
        password: 'wrong-password',
        device_name: 'Android Phone',
      },
    });
    expect(badLogin.status).toBe(401);

    const loginB = await req(env, 'POST', '/v1/auth/login', {
      body: {
        account_handle: 'deb@sutra.ink',
        password: 'super-secret-password',
        device_name: 'Android Phone',
      },
    });
    expect(loginB.status).toBe(200);
    expect(loginB.json.has_vault_header).toBe(true);
    expect(loginB.json.device_id).not.toBe(reg.json.device_id);

    // 5. Device B fetches VaultHeader and pulls paginated envelopes
    const vhGet = await req(env, 'GET', '/v1/vault/header', { token: loginB.json.access_token });
    expect(vhGet.status).toBe(200);
    expect(vhGet.json.vault_header_json).toContain('01950000-0000-7000-8000-000000000001');

    const page1 = await req(env, 'GET', '/v1/sync/pull?after_seq=0&limit=1', {
      token: loginB.json.access_token,
    });
    expect(page1.status).toBe(200);
    expect(page1.json.has_more).toBe(true);
    expect(page1.json.latest_seq).toBe(2);
    expect(page1.json.envelopes).toHaveLength(1);
    expect(page1.json.envelopes[0].envelope.op_id).toBe(op1);
    expect(page1.json.envelopes[0].envelope.nonce).toEqual(Array(24).fill(7));
    expect(page1.json.envelopes[0].envelope.ciphertext).toEqual(ct1);

    const page2 = await req(env, 'GET', '/v1/sync/pull?after_seq=1&limit=10', {
      token: loginB.json.access_token,
    });
    expect(page2.status).toBe(200);
    expect(page2.json.has_more).toBe(false);
    expect(page2.json.envelopes).toHaveLength(1);
    expect(page2.json.envelopes[0].envelope.op_id).toBe(op2);
  });

  it('rejects unauthenticated requests and returns 501 on /v1/sync/ws', async () => {
    const env: Env = { DB: createMockD1() };
    const unauth = await req(env, 'GET', '/v1/sync/pull?after_seq=0');
    expect(unauth.status).toBe(401);

    const ws = await req(env, 'GET', '/v1/sync/ws');
    expect(ws.status).toBe(501);
  });
});
