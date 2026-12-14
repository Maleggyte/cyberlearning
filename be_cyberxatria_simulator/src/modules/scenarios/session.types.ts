
import type { ScenarioOutcome } from "../../../shared/scenario";

export type SessionStatus = "in-progress" | "completed" | "abandoned";

export interface ScenarioSession {
    id: string;
    scenarioId: string;
    mode?: "preview";
    status: SessionStatus;
    startedAt: string;
    expiresAt: string;
    completedAt?: string;
    durationSeconds?: number;
    evaluation?: { outcome: ScenarioOutcome | null } & (
        { score: number; maxScore: number } | { mode: "non_scoring" }
    );
}

