<script lang="ts">
  import type { SyncConnectRequest, VaultSyncStatus } from '../lib/bridge';
  import { playHankoStampSound, playPaperTurnSound } from '../lib/edoAudio';

  interface Props {
    open: boolean;
    status: VaultSyncStatus;
    busy: boolean;
    onClose: () => void;
    onSetupVault: (passphrase: string) => Promise<string>;
    onUnlockVault: (secret: string, useRecovery: boolean) => Promise<void>;
    onLockVault: () => Promise<void>;
    onConnectSync: (req: SyncConnectRequest) => Promise<string | null>;
    onSyncNow: () => Promise<{ pushed: number; applied: number }>;
    onDisconnectSync: () => Promise<void>;
  }

  let {
    open,
    status,
    busy,
    onClose,
    onSetupVault,
    onUnlockVault,
    onLockVault,
    onConnectSync,
    onSyncNow,
    onDisconnectSync,
  }: Props = $props();

  let tab = $state<'sync' | 'vault'>('sync');
  let authMode = $state<'register' | 'login'>('register');
  let serverUrl = $state('https://sutra-sync.sutra-sync-worker.workers.dev');
  let accountHandle = $state('');
  let accountPassword = $state('');
  let vaultPassphrase = $state('');
  let confirmPassphrase = $state('');
  let unlockSecret = $state('');
  let useRecoveryKey = $state(false);
  let recoveryKeyBanner = $state<string | null>(null);
  let notice = $state<string | null>(null);
  let errorMsg = $state<string | null>(null);
  let copied = $state(false);

  $effect(() => {
    if (open) {
      if (status.vault_initialized && !status.vault_unlocked) {
        tab = 'vault';
      }
    } else {
      recoveryKeyBanner = null;
      accountPassword = '';
      vaultPassphrase = '';
      confirmPassphrase = '';
      unlockSecret = '';
      notice = null;
      errorMsg = null;
      copied = false;
    }
  });

  function clearFeedback(): void {
    notice = null;
    errorMsg = null;
  }

  async function triggerDisconnect(): Promise<void> {
    clearFeedback();
    try {
      await onDisconnectSync();
      notice = 'Sync disconnected.';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : String(err);
    }
  }

  async function triggerLockVault(): Promise<void> {
    clearFeedback();
    try {
      await onLockVault();
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : String(err);
    }
  }

  async function submitVaultSetup(): Promise<void> {
    clearFeedback();
    if (vaultPassphrase.length < 8) {
      errorMsg = 'Passphrase must be at least 8 characters.';
      return;
    }
    if (vaultPassphrase !== confirmPassphrase) {
      errorMsg = 'Passphrases do not match.';
      return;
    }
    try {
      const rec = await onSetupVault(vaultPassphrase);
      playHankoStampSound();
      recoveryKeyBanner = rec;
      vaultPassphrase = '';
      confirmPassphrase = '';
      notice = 'Vault sealed with Argon2id + XChaCha20-Poly1305. Save your Recovery Key below.';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : String(err);
    }
  }

  async function submitUnlock(): Promise<void> {
    clearFeedback();
    try {
      await onUnlockVault(unlockSecret, useRecoveryKey);
      playHankoStampSound();
      unlockSecret = '';
      notice = 'Vault unlocked.';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : String(err);
    }
  }

  async function submitConnectSync(): Promise<void> {
    clearFeedback();
    if (!accountHandle.trim() || accountPassword.length < 8 || vaultPassphrase.length < 8) {
      errorMsg = 'Enter handle, 8+ char account password, and 8+ char vault passphrase.';
      return;
    }
    try {
      const rec = await onConnectSync({
        server_url: serverUrl.trim(),
        account_handle: accountHandle.trim(),
        account_password: accountPassword,
        vault_passphrase: vaultPassphrase,
        mode: authMode,
      });
      playHankoStampSound();
      if (rec) recoveryKeyBanner = rec;
      accountPassword = '';
      vaultPassphrase = '';
      notice = 'Connected & encrypted sync complete!';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : String(err);
    }
  }

  async function triggerSyncNow(): Promise<void> {
    clearFeedback();
    try {
      const res = await onSyncNow();
      playPaperTurnSound();
      notice = `Synced cleanly · pushed ${res.pushed}, received ${res.applied}.`;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : String(err);
    }
  }

  async function copyRecoveryKey(): Promise<void> {
    if (!recoveryKeyBanner) return;
    try {
      await navigator.clipboard.writeText(recoveryKeyBanner);
      copied = true;
      window.setTimeout(() => (copied = false), 1800);
    } catch {
      // ignore clipboard restrictions in headless tests
    }
  }
</script>

{#if open}
  <div
    class="vs-scrim"
    role="presentation"
    onclick={(e) => e.target === e.currentTarget && onClose()}
  >
    <div class="vs-dialog" role="dialog" aria-label="Encrypted Sync and Vault Lock">
      <header class="vs-head">
        <div class="vs-title">
          <span class="vs-chop">鎖</span>
          <div>
            <h2>Encrypted Sync &amp; Vault Lock</h2>
            <small>Zero-Knowledge Argon2id + XChaCha20-Poly1305</small>
          </div>
        </div>
        <button type="button" class="vs-close" onclick={onClose} aria-label="Close Sync Dialog">×</button>
      </header>

      <div class="vs-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sync'}
          class={['vs-tab', tab === 'sync' && 'active']}
          onclick={() => {
            clearFeedback();
            tab = 'sync';
          }}
        >
          雲 Multi-Device Sync
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'vault'}
          class={['vs-tab', tab === 'vault' && 'active']}
          onclick={() => {
            clearFeedback();
            tab = 'vault';
          }}
        >
          鎖 Vault Passphrase
        </button>
      </div>

      {#if recoveryKeyBanner}
        <div class="recovery-card" role="status">
          <div class="rc-head">
            <strong>Backup Recovery Key (Shown Once)</strong>
            <button type="button" class="vs-btn sm" onclick={() => void copyRecoveryKey()}>
              {copied ? 'Copied ✓' : 'Copy Key'}
            </button>
          </div>
          <code>{recoveryKeyBanner}</code>
          <small>Store this offline. It is the only way to recover your encrypted journal if you forget your passphrase.</small>
        </div>
      {/if}

      {#if tab === 'sync'}
        {#if status.sync_connected}
          <div class="status-box">
            <div class="st-row">
              <span>Account</span>
              <strong>{status.account_handle}</strong>
            </div>
            <div class="st-row">
              <span>Relay Server</span>
              <code>{status.server_url}</code>
            </div>
            <div class="st-row">
              <span>Pending Local Ops</span>
              <strong>{status.pending_ops}</strong>
            </div>
            <div class="st-row">
              <span>Last Synced</span>
              <strong>{status.last_sync_at ? status.last_sync_at.slice(0, 19).replace('T', ' ') : 'Never'}</strong>
            </div>
          </div>

          <div class="vs-actions">
            <button
              type="button"
              class="vs-btn primary"
              disabled={busy || !status.vault_unlocked}
              onclick={() => void triggerSyncNow()}
            >
              {busy ? 'Syncing…' : '↻ Sync Encrypted Now'}
            </button>
            <button
              type="button"
              class="vs-btn danger"
              disabled={busy}
              onclick={() => void triggerDisconnect()}
            >
              Disconnect
            </button>
          </div>
        {:else}
          <div class="mode-toggle">
            <button
              type="button"
              class={['mode-pill', authMode === 'register' && 'on']}
              onclick={() => (authMode = 'register')}
            >
              Create Sync Account
            </button>
            <button
              type="button"
              class={['mode-pill', authMode === 'login' && 'on']}
              onclick={() => (authMode = 'login')}
            >
              Sign In (Existing Device)
            </button>
          </div>

          <form
            class="vs-form"
            onsubmit={(e) => {
              e.preventDefault();
              void submitConnectSync();
            }}
          >
            <label>
              <span>SUTRA Sync Server URL</span>
              <input type="url" bind:value={serverUrl} placeholder="https://sutra-sync.sutra-sync-worker.workers.dev" required />
            </label>
            <div class="vs-grid">
              <label>
                <span>Account Handle / Email</span>
                <input type="text" bind:value={accountHandle} placeholder="you@sutra.ink" required />
              </label>
              <label>
                <span>Account Login Password</span>
                <input type="password" bind:value={accountPassword} placeholder="8+ characters" required />
              </label>
            </div>
            <label>
              <span>End-to-End Vault Passphrase (Never Sent to Server)</span>
              <input
                type="password"
                bind:value={vaultPassphrase}
                placeholder="Encrypts all books, moods & photos before leaving this PC"
                required
              />
            </label>

            <div class="vs-actions">
              <button type="submit" class="vs-btn primary" disabled={busy}>
                {busy
                  ? 'Connecting…'
                  : authMode === 'register'
                    ? 'Register & Start Encrypted Sync'
                    : 'Sign In & Pull Encrypted Books'}
              </button>
            </div>
          </form>
        {/if}
      {:else}
        {#if !status.vault_initialized}
          <form
            class="vs-form"
            onsubmit={(e) => {
              e.preventDefault();
              void submitVaultSetup();
            }}
          >
            <p class="vs-copy">
              Seal SUTRA behind a local passphrase. Your master key is derived locally with
              <strong>Argon2id</strong> and never stored in plaintext.
            </p>
            <label>
              <span>New Vault Passphrase</span>
              <input type="password" bind:value={vaultPassphrase} placeholder="At least 8 characters" required />
            </label>
            <label>
              <span>Confirm Vault Passphrase</span>
              <input type="password" bind:value={confirmPassphrase} placeholder="Repeat passphrase" required />
            </label>
            <div class="vs-actions">
              <button type="submit" class="vs-btn primary" disabled={busy}>
                {busy ? 'Sealing…' : '鎖 Enable Vault Lock'}
              </button>
            </div>
          </form>
        {:else if status.vault_unlocked}
          <div class="status-box">
            <div class="st-row">
              <span>Vault State</span>
              <strong>Unlocked · Master Key in RAM</strong>
            </div>
            <div class="st-row">
              <span>Cipher</span>
              <code>Argon2id + XChaCha20-Poly1305</code>
            </div>
          </div>
          <div class="vs-actions">
            <button
              type="button"
              class="vs-btn primary"
              disabled={busy}
              onclick={() => void triggerLockVault()}
            >
              鎖 Seal &amp; Lock Book Now
            </button>
          </div>
        {:else}
          <form
            class="vs-form"
            onsubmit={(e) => {
              e.preventDefault();
              void submitUnlock();
            }}
          >
            <label>
              <span>{useRecoveryKey ? 'Recovery Key (SUTRA-XXXX-...)' : 'Vault Passphrase'}</span>
              <input
                type={useRecoveryKey ? 'text' : 'password'}
                bind:value={unlockSecret}
                placeholder={useRecoveryKey ? 'SUTRA-XXXX-...' : 'Enter your passphrase'}
                required
              />
            </label>
            <div class="vs-actions">
              <button type="button" class="vs-btn" onclick={() => (useRecoveryKey = !useRecoveryKey)}>
                {useRecoveryKey ? 'Use Passphrase' : 'Use Recovery Key'}
              </button>
              <button type="submit" class="vs-btn primary" disabled={busy}>
                {busy ? 'Unlocking…' : 'Unclasp Vault'}
              </button>
            </div>
          </form>
        {/if}
      {/if}

      {#if notice}
        <div class="vs-feedback ok">{notice}</div>
      {/if}
      {#if errorMsg}
        <div class="vs-feedback err" role="alert">{errorMsg}</div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .vs-scrim {
    position: fixed;
    inset: 0;
    z-index: 70;
    background: rgba(12, 9, 14, 0.54);
    display: grid;
    place-items: center;
    padding: 20px;
  }

  .vs-dialog {
    width: min(560px, 94vw);
    max-height: 90vh;
    overflow-y: auto;
    background-color: #f4ecdc;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 2.5px solid #16110e;
    outline: 1.5px solid rgba(168, 50, 38, 0.34);
    outline-offset: -5px;
    padding: 16px 18px;
    box-shadow: 7px 7px 0 rgba(12, 8, 5, 0.5);
    color: #1f1712;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .vs-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  .vs-title { display: flex; align-items: center; gap: 10px; }

  .vs-chop {
    width: 30px;
    height: 30px;
    background: #a83226;
    color: #faf0dc;
    border: 1.5px solid #16110e;
    font-family: var(--font-brush);
    font-size: 1rem;
    display: grid;
    place-items: center;
  }

  .vs-title h2 { margin: 0; font-family: var(--font-brush); font-size: 1.15rem; font-weight: 400; }
  .vs-title small { display: block; font-family: var(--font-pixel); font-size: 0.48rem; color: #5b4836; }

  .vs-close {
    width: 28px;
    height: 28px;
    background: #fcf6e8;
    border: 1.5px solid #16110e;
    cursor: pointer;
    font-size: 1rem;
  }

  .vs-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }

  .vs-tab {
    background: rgba(255, 250, 240, 0.72);
    border: 1.5px solid #2b1f16;
    padding: 7px 10px;
    font-family: var(--font-brush);
    font-size: 0.84rem;
    color: #3a2b1e;
    cursor: pointer;
  }

  .vs-tab.active {
    background: #1f1712;
    color: #f8edd6;
    border-color: #140e0a;
  }

  .mode-toggle { display: flex; gap: 6px; }

  .mode-pill {
    flex: 1;
    background: rgba(255, 250, 240, 0.65);
    border: 1.5px solid rgba(43, 31, 22, 0.35);
    padding: 5px 8px;
    font-family: var(--font-serif);
    font-size: 0.74rem;
    cursor: pointer;
    color: #3b2d20;
  }

  .mode-pill.on { border-color: #a83226; color: #a83226; font-weight: 600; background: rgba(168, 50, 38, 0.08); }

  .vs-form { display: flex; flex-direction: column; gap: 10px; }
  .vs-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .vs-copy { margin: 0; font-size: 0.8rem; line-height: 1.45; color: #463526; }

  .vs-form label { display: flex; flex-direction: column; gap: 4px; }
  .vs-form label span { font-family: var(--font-brush); font-size: 0.78rem; color: #4c3a29; }
  .vs-form input {
    background: rgba(255, 252, 245, 0.92);
    border: 1.5px solid #2b1f16;
    padding: 7px 10px;
    font-family: var(--font-serif);
    font-size: 0.82rem;
    color: #1c1510;
    user-select: text;
  }

  .status-box {
    background: rgba(255, 251, 242, 0.78);
    border: 1.5px solid #2b1f16;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .st-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 0.78rem; }
  .st-row code { font-family: var(--font-mono); font-size: 0.7rem; color: #5b4836; }

  .recovery-card {
    background: #17141d;
    border: 2px solid #0e0b12;
    outline: 1px solid rgba(224, 184, 114, 0.56);
    outline-offset: -3px;
    padding: 10px 12px;
    color: #f6ebd4;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .rc-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 0.78rem; color: #f2d59a; }
  .recovery-card code {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    word-break: break-all;
    background: rgba(255, 255, 255, 0.06);
    padding: 6px 8px;
    user-select: text;
  }
  .recovery-card small { font-size: 0.66rem; color: #cbb996; }

  .vs-actions { display: flex; justify-content: flex-end; gap: 8px; }

  .vs-btn {
    background: #fcf6e8;
    border: 1.5px solid #17120e;
    color: #1f1712;
    padding: 7px 14px;
    font-family: var(--font-brush);
    font-size: 0.8rem;
    cursor: pointer;
    box-shadow: 2px 2px 0 rgba(16, 10, 6, 0.28);
  }

  .vs-btn.sm { padding: 3px 8px; font-size: 0.68rem; }
  .vs-btn.primary { background: #1f1712; color: #f8edd6; }
  .vs-btn.primary:hover:not(:disabled) { background: #a83226; }
  .vs-btn.danger { border-color: #a83226; color: #a83226; }
  .vs-btn.danger:hover:not(:disabled) { background: #a83226; color: #fff; }
  .vs-btn:disabled { opacity: 0.5; cursor: default; }

  .vs-feedback { padding: 7px 10px; font-size: 0.76rem; border: 1.5px solid; }
  .vs-feedback.ok { background: rgba(79, 122, 109, 0.14); border-color: #4f7a6d; color: #24473d; }
  .vs-feedback.err { background: rgba(168, 50, 38, 0.12); border-color: #a83226; color: #8c2218; }
</style>
