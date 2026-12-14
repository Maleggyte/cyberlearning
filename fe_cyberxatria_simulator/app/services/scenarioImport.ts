import type { ScenarioConfig } from '../types/scenario';
import { isObject, validateScenarioConfig } from '../../shared/scenarioValidation';

export const SCENARIO_STORAGE_KEY = 'windows-simulator.imported-scenarios';
export const SCENARIO_PREVIEW_KEY = 'windows-simulator.admin-preview';

export function decodeScenarioJson(json: string): unknown {
  let value: unknown;
  try {
    const source = json.replace(/^\uFEFF/, '').replace(
      /"(?:[^"\\\r\n]|\\.)*"|\/\/[^\r\n]*/g,
      token => token.startsWith('//') ? '' : token,
    );
    value = JSON.parse(source);
  } catch {
    throw new Error('Isi file bukan JSON atau JSONC yang valid. Periksa tanda kutip, koma antarkolom, dan kurung pada bagian yang baru diubah.');
  }
  if (isObject(value) && !Object.hasOwn(value, 'scenario_id') && value.success === true) {
    value = value.data;
  }
  return value;
}

export function parseScenarioJson(json: string): ScenarioConfig {
  const value = decodeScenarioJson(json);
  const result = validateScenarioConfig(value);
  if (!result.valid) throw new Error(result.errors.slice(0, 5).join('\n'));
  return result.config;
}

export function readImportedScenarios(): ScenarioConfig[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(SCENARIO_STORAGE_KEY) ?? '[]');
    if (!Array.isArray(stored)) return [];
    return stored.flatMap(item => {
      const result = validateScenarioConfig(item);
      return result.valid ? [result.config] : [];
    });
  } catch {
    return [];
  }
}

export function saveImportedScenario(config: ScenarioConfig): ScenarioConfig[] {
  const remaining = readImportedScenarios().filter(item => item.scenario_id !== config.scenario_id);
  return writeImportedScenarios([...remaining, config], 'disimpan');
}

export function deleteImportedScenario(scenarioId: string): ScenarioConfig[] {
  const remaining = readImportedScenarios().filter(item => item.scenario_id !== scenarioId);
  return writeImportedScenarios(remaining, 'dihapus');
}

function writeImportedScenarios(scenarios: ScenarioConfig[], operation: 'disimpan' | 'dihapus'): ScenarioConfig[] {
  try {
    window.localStorage.setItem(SCENARIO_STORAGE_KEY, JSON.stringify(scenarios));
  } catch {
    throw new Error(`Skenario gagal ${operation}. Penyimpanan browser mungkin penuh atau dinonaktifkan.`);
  }
  return scenarios;
}
