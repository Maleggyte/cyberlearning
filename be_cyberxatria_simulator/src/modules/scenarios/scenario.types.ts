
import type { ScenarioCategory, ScenarioLab } from "../../../shared/scenario";

export type { ScenarioCategory };
export type ScenarioDifficulty = "easy" | "medium" | "hard";

export type ScenarioStatus = "available" | "coming-soon";

export interface Scenario {
    id: string;
    title: string;
    description: string;
    category: ScenarioCategory;
    difficulty: ScenarioDifficulty;
    estimatedDurationMinutes: number;
    objectives: string[];
    lab?: ScenarioLab;
    instructions?: string[];
    status: ScenarioStatus;
}
