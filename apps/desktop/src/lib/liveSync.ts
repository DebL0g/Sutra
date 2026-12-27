/**
 * Live auto-sync client for SUTRA Desktop.
 *
 * Connects to `sutra-server`'s `/v1/sync/ws?token=...` WebSocket for instant
 * push wake-ups, and seamlessly falls back to gentle 15-second background HTTP
 * polling when talking to a serverless Cloudflare Worker + D1 relay.
 */
export class LiveSyncWatcher {
  private ws: WebSocket | null = null;
  private url: string | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private backoffMs = 2000;
  private wsEverOpened = false;
  private wsFailures = 0;
  private disposed = false;

  constructor(
    private readonly onDelta: () => void,
    private readonly onStateChange?: (connected: boolean) => void,
  ) {}

  connect(wsUrl: string | null): void {
    if (this.disposed) return;
    if (!wsUrl) {
      this.disconnect();
      return;
    }
    if (
      this.url === wsUrl &&
      ((this.ws && this.ws.readyState <= WebSocket.OPEN) || this.pollTimer !== null)
    ) {
      return;
    }
    this.disconnect();
    this.url = wsUrl;
    this.wsEverOpened = false;
    this.wsFailures = 0;
    this.openSocket();
  }

  private startPollingFallback(): void {
    if (this.disposed || !this.url || this.pollTimer !== null) return;
    this.onStateChange?.(true);
    this.pollTimer = setInterval(() => {
      if (!this.disposed && this.url) {
        this.onDelta();
      }
    }, 15_000);
  }

  private stopPollingFallback(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private openSocket(): void {
    if (this.disposed || !this.url) return;
    if (typeof WebSocket === 'undefined') {
      this.startPollingFallback();
      return;
    }
    try {
      const socket = new WebSocket(this.url);
      this.ws = socket;

      socket.onopen = () => {
        if (this.ws !== socket || this.disposed) return;
        this.wsEverOpened = true;
        this.wsFailures = 0;
        this.backoffMs = 2000;
        this.stopPollingFallback();
        this.onStateChange?.(true);
      };

      socket.onmessage = () => {
        if (this.ws !== socket || this.disposed) return;
        this.onDelta();
      };

      socket.onerror = () => {
        // Handled cleanly in onclose.
      };

      socket.onclose = () => {
        if (this.ws !== socket) return;
        this.ws = null;
        if (this.disposed || !this.url) {
          this.onStateChange?.(false);
          return;
        }

        if (!this.wsEverOpened) {
          this.wsFailures += 1;
          if (this.wsFailures >= 2) {
            // Serverless HTTP-only relay (e.g., Cloudflare Workers + D1): switch cleanly to 15s polling.
            this.startPollingFallback();
            return;
          }
        } else {
          this.onStateChange?.(false);
        }

        const delay = this.backoffMs;
        this.backoffMs = Math.min(20_000, this.backoffMs * 2);
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
        }
        this.reconnectTimer = setTimeout(() => this.openSocket(), delay);
      };
    } catch {
      this.startPollingFallback();
    }
  }

  disconnect(): void {
    this.url = null;
    this.wsEverOpened = false;
    this.wsFailures = 0;
    this.stopPollingFallback();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // Ignore close errors.
      }
      this.ws = null;
    }
    this.onStateChange?.(false);
  }

  dispose(): void {
    this.disposed = true;
    this.disconnect();
  }
}
