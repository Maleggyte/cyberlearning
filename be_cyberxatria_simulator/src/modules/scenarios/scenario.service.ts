import { scenarios } from "./scenario.data";
import { scenarioConfigs } from "./scenario.configs";
import {
    validateScenarioConfig,
    type ScenarioConfig,
    type ValidationResult,
} from "./scenario.schema";
import type { Scenario } from "./scenario.types";
import { labScenarioSummary } from "../../../shared/labScenarios";
import { selectCuratedScenarios } from "../../../shared/scenarioCatalog";

const validatedConfigs = new Map<string, ScenarioConfig | undefined>();
const curatedScenarios = selectCuratedScenarios(scenarios);
let remoteConfigs = new Map<string, ScenarioConfig>();
let remoteCatalog: Scenario[] = [];

export function replaceRemoteScenarios(entries: unknown[]) {
    const configs = new Map<string, ScenarioConfig>();
    for (const entry of entries) {
        const validation = validateScenarioConfig(entry);
        if (!validation.valid) continue;
        const config = validation.config;
        if (!Object.hasOwn(scenarioConfigs, config.scenario_id)) configs.set(config.scenario_id, config);
    }
    remoteCatalog = Array.from(configs.values(), labScenarioSummary);
    remoteConfigs = configs;
}

export const getCuratedScenarios = (): Scenario[] => curatedScenarios;
export const getCustomScenarios = (): Scenario[] => remoteCatalog;
export const isBuiltInScenario = (id: string) => Object.hasOwn(scenarioConfigs, id);

export const getScenarioById = (id: string): Scenario | undefined => {
    return scenarios.find((scenario) => scenario.id === id) ?? remoteCatalog.find((scenario) => scenario.id === id);
};

export const getScenarioConfigById = (
    id: string
): ScenarioConfig | undefined => {
    if (!Object.hasOwn(scenarioConfigs, id)) return remoteConfigs.get(id);
    if (validatedConfigs.has(id)) return validatedConfigs.get(id);
    const validation = validateScenarioConfig(scenarioConfigs[id]);
    const config = validation.valid ? validation.config : undefined;
    validatedConfigs.set(id, config);
    return config;
};

export const validateCustomScenario = (payload: unknown): ValidationResult => {
    return validateScenarioConfig(payload);
};
