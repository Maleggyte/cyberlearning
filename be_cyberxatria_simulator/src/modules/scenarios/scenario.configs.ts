import { validateScenarioConfig, type ScenarioConfig } from "./scenario.schema";
import { additionalScenarioConfigs } from "../../../shared/scenarioCatalog";
import { labScenarioConfigs } from "../../../shared/labScenarios";
import emailPhishingJson from "./email-phishing-basic.json";

const emailPhishing = validateScenarioConfig(emailPhishingJson);
if (!emailPhishing.valid) {
    throw new Error("email-phishing-basic.json tidak valid: " + emailPhishing.errors.join("; "));
}

export const scenarioConfigs: Record<string, ScenarioConfig> = {
    ...additionalScenarioConfigs,
    ...labScenarioConfigs,
    "email-phishing-basic": emailPhishing.config,
};
