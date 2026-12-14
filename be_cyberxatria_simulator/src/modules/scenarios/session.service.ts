
import type { ScenarioSession } from "./session.types";

import { getScenarioById, getScenarioConfigById } from "./scenario.service";
import type { ScenarioConfig } from "./scenario.schema";

// Temporary storage for local development
const sessions = new Map<string, ScenarioSession>();
const accessTokens = new Map<string, string>();
const previews = new Map<string, ScenarioConfig>();
const activeConfigs = new Map<string, ScenarioConfig>();
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

function createSession(scenarioId: string, config?: ScenarioConfig) {
    const started = Date.now();
    const session: ScenarioSession = {
        id: crypto.randomUUID(),
        scenarioId,
        ...(config && { mode: "preview" as const }),
        status: "in-progress",
        startedAt: new Date(started).toISOString(),
        expiresAt: new Date(started + SESSION_TTL_MS).toISOString(),
    };

    sessions.set(session.id, session);
    if (config) previews.set(session.id, config);

    const accessToken = [...crypto.getRandomValues(new Uint8Array(32))]
        .map(byte => byte.toString(16).padStart(2, "0")).join("");
    accessTokens.set(session.id, accessToken);
    return { session, accessToken };
}

export function startScenarioSession(scenarioId: string) {
    if (getScenarioById(scenarioId)?.status !== "available") return undefined;
    const config = getScenarioConfigById(scenarioId);
    if (!config) return undefined;
    const result = createSession(scenarioId);
    for (const id of activeConfigs.keys()) {
        if (Date.parse(sessions.get(id)!.expiresAt) <= Date.now()) activeConfigs.delete(id);
    }
    activeConfigs.set(result.session.id, config);
    return result;
}

export function startPreviewSession(config: ScenarioConfig) {
    const now = Date.now();
    for (const id of previews.keys()) {
        if (Date.parse(sessions.get(id)!.expiresAt) <= now) previews.delete(id);
    }
    if (previews.size < 32) return createSession(config.scenario_id, config);
}

export function getSessionBrowserConfig(session: ScenarioSession) {
    return session.mode === "preview" ? previews.get(session.id) : activeConfigs.get(session.id);
}

export function authorizeSession(sessionId: string, authorization: string | undefined, activeOnly = true) {
    const token = accessTokens.get(sessionId);
    if (!token || authorization !== `Bearer ${token}`) return { status: 401 } as const;
    const session = sessions.get(sessionId)!;
    if (Date.parse(session.expiresAt) <= Date.now()) return { status: 410 } as const;
    if (activeOnly && session.status !== "in-progress") return { status: 409 } as const;
    return { status: 200, session } as const;
}

export const getSessionById = (
    sessionId: string
): ScenarioSession | undefined => {
    return sessions.get(sessionId);
};

export const completeScenarioSession = (
    sessionId: string,
    evaluation?: ScenarioSession['evaluation'],
    status: 'completed' | 'abandoned' = 'completed',
): ScenarioSession | undefined => {
    const session = sessions.get(sessionId);

    if (!session || session.status !== "in-progress") {
        return undefined;
    }

    const completedAt = new Date();

    const startedAt = new Date(session.startedAt);

    const durationSeconds = Math.max(
        0,
        Math.floor((completedAt.getTime() - startedAt.getTime()) / 1000)
    );

    const completedSession: ScenarioSession = {
        ...session,
        status,
        completedAt: completedAt.toISOString(),
        durationSeconds,
        ...(evaluation && { evaluation }),
    };

    sessions.set(sessionId, completedSession);
    previews.delete(sessionId);
    activeConfigs.delete(sessionId);

    return completedSession;
};
