
import type { Scenario } from "./scenario.types";
import { scenarioConfigs } from "./scenario.configs";
import { labScenarioSummary } from "../../../shared/labScenarios";

export const scenarios: Scenario[] = Object.values(scenarioConfigs).map(labScenarioSummary);
