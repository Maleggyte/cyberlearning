import { FALLBACK_SCENARIOS, FALLBACK_SCENARIO_LIST } from '../../shared/fallbackScenarios';
import type { ScenarioConfig, ScenarioSummary } from '../types/scenario';
import { validateScenarioConfig } from '../../shared/scenarioValidation';
import { CURATED_SCENARIO_IDS, selectCuratedScenarios } from '../../shared/scenarioCatalog';

import { scenarioApiBase as API_BASE_URL } from './scenarioApi';

export interface LoadedScenarioResult {
  config: ScenarioConfig;
  source: 'server' | 'fallback';
  errorReason?: string;
  loadedAt: string;
}

async function fetchJson(url: string, timeoutMs: number, signal?: AbortSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    signal?.throwIfAborted();
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export async function fetchScenarioList(signal?: AbortSignal): Promise<{
  scenarios: ScenarioSummary[];
  source: 'server' | 'fallback';
}> {
  try {
    const [json, custom] = await Promise.all([
      fetchJson(`${API_BASE_URL}/api/scenarios`, 3000, signal),
      fetchJson(`${API_BASE_URL}/api/scenarios?source=custom`, 3000, signal).catch(() => null),
    ]);
    if (!json?.success || !Array.isArray(json.data)) {
      throw new Error('Invalid scenario list payload');
    }
    const scenarios = selectCuratedScenarios<ScenarioSummary>(json.data);
    if (scenarios.length !== CURATED_SCENARIO_IDS.length) throw new Error('Katalog skenario belum lengkap.');
    return {
      scenarios: [...scenarios, ...(custom?.success && Array.isArray(custom.data) ? custom.data : [])],
      source: 'server',
    };
  } catch {
    signal?.throwIfAborted();
    return {
      scenarios: FALLBACK_SCENARIO_LIST,
      source: 'fallback',
    };
  }
}

export async function loadScenarioConfig(
  scenarioId: string,
  signal?: AbortSignal,
): Promise<LoadedScenarioResult> {
  try {
    const json = await fetchJson(
      `${API_BASE_URL}/api/scenarios/${encodeURIComponent(scenarioId)}/config`,
      3500,
      signal,
    );

    const validation = validateScenarioConfig(json?.data);
    if (!json?.success || !validation.valid) {
      throw new Error('Invalid scenario JSON schema from server');
    }

    return {
      config: validation.config,
      source: 'server',
      loadedAt: json.loaded_at || new Date().toISOString(),
    };
  } catch (err) {
    signal?.throwIfAborted();
    if (!Object.hasOwn(FALLBACK_SCENARIOS, scenarioId)) throw new Error('Skenario ini belum tersedia secara offline.');
    const fallback = FALLBACK_SCENARIOS[scenarioId];

    return {
      config: fallback,
      source: 'fallback',
      errorReason: err instanceof Error ? err.message : 'Network unavailable',
      loadedAt: new Date().toISOString(),
    };
  }
}
