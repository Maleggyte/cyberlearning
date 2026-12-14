import type { BrowserPageData, ScenarioConfig, ScenarioDownload } from '../types/scenario';
import type { TerminalActivity } from '../../shared/terminalActivity';
import { scenarioApiBase } from './scenarioApi';

const api = scenarioApiBase;
const route = '/api/scenarios';

async function request(path: string, body?: object, token?: string, signal?: AbortSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    signal?.throwIfAborted();
    const response = await fetch(api + route + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body ?? {}),
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) throw new BrowserRequestError(response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export class BrowserRequestError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

export class BrowserSession {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(readonly id: string, readonly scenarioId: string, readonly expiresAt: number, private readonly token: string) {}

  async navigate(url: string, signal: AbortSignal): Promise<{ url: string; page: BrowserPageData }> {
    const response = await request(`/sessions/${this.id}/browser/navigate`, { url, scenarioId: this.scenarioId }, this.token, signal);
    return response.data;
  }

  async download(url: string, fileName: string, signal: AbortSignal): Promise<ScenarioDownload> {
    const response = await request(`/sessions/${this.id}/browser/navigate`, {
      url, scenarioId: this.scenarioId, kind: 'download', fileName,
    }, this.token, signal);
    return response.data;
  }

  visitLive(url: string, tabId: number, signal: AbortSignal) {
    const operation = this.queue.then(() => request(`/sessions/${this.id}/browser/navigate`, {
      url, scenarioId: this.scenarioId, kind: 'live-visit', tabId,
    }, this.token, signal));
    this.queue = operation.catch(() => {});
    return operation;
  }

  record(eventType: string, tabId?: number, url?: string, application = 'browser') {
    return this.recordActivity(eventType, { application, tabId, url });
  }

  recordScenarioAction(eventType: string, target?: string) {
    return this.recordActivity(eventType, { application: 'scenario', target });
  }

  recordTerminal(activity: TerminalActivity, durationMs: number, labAction?: { target?: string }) {
    return this.recordActivity('terminal_command', {
      application: 'terminal', ...activity, durationMs,
      ...(labAction && { scenarioAction: true, target: labAction.target }),
    });
  }

  private recordActivity(eventType: string, metadata: object) {
    const eventId = crypto.randomUUID();
    const operation = this.queue.then(() => request(`/sessions/${this.id}/activities`, {
      eventType, eventId, metadata,
    }, this.token));
    this.queue = operation.catch(() => {});
    return operation;
  }

  complete(abandon = false) {
    return this.queue.then(() => request(`/sessions/${this.id}/complete`, abandon ? { abandon } : {}, this.token));
  }
}

export async function startBrowserSession(scenarioId: string, signal?: AbortSignal, preview?: ScenarioConfig) {
  const path = preview ? '/sessions/preview' : `/${encodeURIComponent(scenarioId)}/start`;
  const response = await request(path, preview, undefined, signal);
  const expiresAt = Date.parse(response.data?.expiresAt);
  if (typeof response.data?.id !== 'string' || typeof response.accessToken !== 'string' || !Number.isFinite(expiresAt)) {
    throw new Error('Respons sesi pembelajaran tidak valid');
  }
  return new BrowserSession(response.data.id, scenarioId, expiresAt, response.accessToken);
}
