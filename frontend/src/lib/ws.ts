import { api, getSessionApiKey, WS_BASE_URL } from './api';
import type { EventEnvelope, RoleRoom } from '../types/contracts';

export interface WsClientOptions {
  role: RoleRoom;
  onEvent: (envelope: EventEnvelope) => void;
  onStatusChange?: (connected: boolean) => void;
  maxRetries?: number;
}

/**
 * Auto-reconnecting WebSocket client aligned with DineYatra's unified EventEnvelope.
 * Uses exponential backoff (0.8s -> 1.6s -> 3.2s -> max 12s) and safe teardown.
 */
export class DineYatraWS {
  private ws: WebSocket | null = null;
  private retryCount = 0;
  private retryTimer: number | null = null;
  private pingTimer: number | null = null;
  private closedManually = false;
  private readonly opts: WsClientOptions;

  constructor(opts: WsClientOptions) {
    this.opts = opts;
  }

  connect(): void {
    if (this.closedManually) return;
    this.clearTimers();

    const role = this.opts.role;
    // Never connect to bare "guest", empty "guest:", or "all" rooms (backend rejects them).
    if (role === ('guest' as string) || role === ('all' as string) || (role.startsWith('guest:') && !role.slice(6).trim())) {
      this.opts.onStatusChange?.(false);
      return;
    }

    const url = `${WS_BASE_URL}/ws/${role}`;
    if (getSessionApiKey() && !role.startsWith('guest:')) {
      // Exchange API key for a single-use 30s WS ticket so keys never appear in URLs/logs.
      void api
        .createWsTicket(role)
        .then(({ ticket }) => {
          if (this.closedManually) return;
          this.openSocket(`${url}?ticket=${encodeURIComponent(ticket)}`);
        })
        .catch(() => {
          this.opts.onStatusChange?.(false);
          if (!this.closedManually) this.scheduleReconnect();
        });
      return;
    }
    this.openSocket(url);
  }

  private openSocket(url: string): void {
    try {
      this.ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this.retryCount = 0;
      this.opts.onStatusChange?.(true);
      // Lightweight keep-alive ping every 25s
      this.pingTimer = window.setInterval(() => {
        if (this.ws?.readyState === WebSocket.OPEN) {
          this.ws.send('ping');
        }
      }, 25_000);
    };

    this.ws.onmessage = (evt) => {
      if (typeof evt.data !== 'string' || evt.data === 'pong') return;
      try {
        const parsed = JSON.parse(evt.data) as EventEnvelope;
        if (parsed && typeof parsed.event === 'string') {
          this.opts.onEvent(parsed);
        }
      } catch {
        // ignore non-JSON control messages
      }
    };

    this.ws.onerror = () => {
      this.opts.onStatusChange?.(false);
    };

    this.ws.onclose = () => {
      this.opts.onStatusChange?.(false);
      this.clearPing();
      if (!this.closedManually) {
        this.scheduleReconnect();
      }
    };
  }

  private scheduleReconnect(): void {
    const maxRetries = this.opts.maxRetries ?? 12;
    if (this.retryCount >= maxRetries) return;
    const delay = Math.min(12_000, 800 * Math.pow(2, this.retryCount));
    this.retryCount += 1;
    this.retryTimer = window.setTimeout(() => this.connect(), delay);
  }

  private clearPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearPing();
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  disconnect(): void {
    this.closedManually = true;
    this.clearTimers();
    try {
      this.ws?.close();
    } catch {
      // no-op
    }
    this.ws = null;
    this.opts.onStatusChange?.(false);
  }
}
