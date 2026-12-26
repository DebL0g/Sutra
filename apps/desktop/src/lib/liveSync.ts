/**
 * Live WebSocket auto-sync client for SUTRA Desktop.
 * Subscribes to `sutra-server`'s `/v1/sync/ws?token=...` channel, reconnects
 * with exponential backoff, and triggers `onDelta` whenever another device pushes.
 */
export class LiveSyncWatcher {
  private ws: WebSocket | null = null;
  private url: string | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private backoffMs = 2000;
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
    if (this.url === wsUrl && this.ws && this.ws.readyState <= WebSocket.OPEN) {
      return;
    }
    this.disconnect();
    this.url = wsUrl;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.disposed || !this.url || typeof WebSocket === 'undefined') return;
    try {
      const socket = new WebSocket(this.url);
      this.ws = socket;

      socket.onopen = () => {
        this.backoffMs = 2000;
        this.onStateChange?.(true);
      };

      socket.onmessage = () => {
        this.onDelta();
      };

      socket.onerror = () => {
        this.onStateChange?.(false);
      };

      socket.onclose = () => {
        this.onStateChange?.(false);
        this.ws = null;
        if (!this.disposed && this.url) {
          const delay = this.backoffMs;
          this.backoffMs = Math.min(20_000, this.backoffMs * 2);
          this.reconnectTimer = setTimeout(() => this.openSocket(), delay);
        }
      };
    } catch {
      this.onStateChange?.(false);
    }
  }

  disconnect(): void {
    this.url = null;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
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
