import { useEffect, useRef, useState } from 'react';
import type { ScenarioDownload } from '../../../types/scenario';
import type { DownloadControls } from '../DownloadButton';
import type { Transfer } from './BrowserTools';

type Location = { tabId: number; url: string };
type Task = { timer: ReturnType<typeof setInterval>; location: Location };
type Authorize = (file: ScenarioDownload, location: Location, signal: AbortSignal) => Promise<ScenarioDownload>;

export function useBrowserDownloads({ onDownload, isDownloaded }: DownloadControls, track: (event: string, tabId: number, url: string) => void, authorize?: Authorize) {
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const tasks = useRef(new Map<string, Task>());
  const checks = useRef(new Map<string, AbortController>());

  useEffect(() => {
    const pending = tasks.current;
    const authorizations = checks.current;
    return () => {
      for (const task of pending.values()) clearInterval(task.timer);
      pending.clear();
      for (const request of authorizations.values()) request.abort();
      authorizations.clear();
    };
  }, []);

  async function start(file: ScenarioDownload, location: Location) {
    if (!onDownload || checks.current.has(file.name) || tasks.current.has(file.name) || isDownloaded?.(file.name)) return;
    setTransfers(current => [{ file, progress: 0, status: 'running' }, ...current.filter(item => item.file.name !== file.name)]);
    if (authorize) {
      const request = new AbortController();
      checks.current.set(file.name, request);
      try {
        file = await authorize(file, location, request.signal);
        if (request.signal.aborted) return;
      } catch {
        if (!request.signal.aborted) setTransfers(current => current.map(item => item.file.name === file.name ? { ...item, status: 'blocked' } : item));
        return;
      } finally {
        if (checks.current.get(file.name) === request) checks.current.delete(file.name);
      }
    }
    const { tabId, url } = location;
    let progress = 0;
    track('download_started', tabId, url);
    const timer = setInterval(() => {
      progress += 20;
      if (progress >= 100) {
        clearInterval(timer);
        tasks.current.delete(file.name);
        track('download_completed', tabId, url);
        track('file_downloaded', tabId, url);
        onDownload(file);
      }
      const next = progress;
      setTransfers(current => current.map(item => item.file.name === file.name
        ? { ...item, progress: next, status: next >= 100 ? 'completed' : 'running' } : item));
    }, 220);
    tasks.current.set(file.name, { timer, location });
  }

  function cancel(file: ScenarioDownload) {
    const request = checks.current.get(file.name);
    request?.abort();
    checks.current.delete(file.name);
    const task = tasks.current.get(file.name);
    if (!request && !task) return;
    if (task) {
      clearInterval(task.timer);
      tasks.current.delete(file.name);
      track('download_cancelled', task.location.tabId, task.location.url);
    }
    setTransfers(current => current.map(item => item.file.name === file.name ? { ...item, status: 'cancelled' } : item));
  }

  return { transfers, start, cancel };
}
