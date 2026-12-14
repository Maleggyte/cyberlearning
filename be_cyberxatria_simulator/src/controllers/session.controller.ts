
import type { Request, Response } from "express";

import {
    startScenarioSession,
    getSessionById,
    completeScenarioSession,
    authorizeSession,
    startPreviewSession,
    getSessionBrowserConfig,
} from "../modules/scenarios/session.service";
import { validateCustomScenario } from "../modules/scenarios/scenario.service";
import { getSessionActivities } from "../modules/scenarios/activity.service";
import { ScenarioRun } from "../../shared/scenarioEngine";
import { getPointsEvaluation, tracksScenarioActions, type TriggerEventType } from "../../shared/scenario";

export function startPreview(req: Request, res: Response): void {
    res.set("Cache-Control", "no-store");
    const validation = validateCustomScenario(req.body);
    if (!validation.valid) {
        res.status(400).json({ success: false, errors: validation.errors });
        return;
    }
    const result = startPreviewSession(validation.config);
    if (!result) {
        res.status(429).json({ success: false, message: "Preview session limit reached" });
        return;
    }
    res.status(201).json({ success: true, data: result.session, accessToken: result.accessToken });
}

export const startSession = (
    req: Request<{ scenarioId: string }>,
    res: Response
): void => {
    const result = startScenarioSession(req.params.scenarioId);

    if (!result) {
        res.status(404).json({
            success: false,
            message: "Scenario not found or unavailable",
        });
        return;
    }

    res.set("Cache-Control", "no-store").status(201).json({
        success: true,
        message: "Scenario session started",
        data: result.session,
        accessToken: result.accessToken,
    });
};

export const getSession = (
    req: Request<{ sessionId: string }>,
    res: Response
): void => {
    const access = authorizeSession(req.params.sessionId, req.get("Authorization"), false);
    if (access.status !== 200) {
        res.status(access.status).json({ success: false, message: "Session access denied" });
        return;
    }
    const session = getSessionById(req.params.sessionId);

    if (!session) {
        res.status(404).json({
            success: false,
            message: "Session not found",
        });
        return;
    }

    res.status(200).json({
        success: true,
        data: session,
    });
};

export const completeSession = (
    req: Request<{ sessionId: string }>,
    res: Response
): void => {
    const access = authorizeSession(req.params.sessionId, req.get("Authorization"));
    if (access.status !== 200) {
        res.status(access.status).json({ success: false, message: "Session access denied" });
        return;
    }
    const config = getSessionBrowserConfig(access.session);
    const nonScoring = config?.evaluation?.mode === "non_scoring";
    const abandoned = nonScoring && req.body?.abandon === true;
    let evaluation;
    if (config && tracksScenarioActions(config) && !abandoned) {
        const run = new ScenarioRun(config);
        for (const activity of getSessionActivities(access.session.id) ?? []) {
            if (activity.metadata?.application !== 'scenario' && activity.metadata?.scenarioAction !== true) continue;
            const { target } = activity.metadata;
            run.dispatch({ event: activity.eventType as TriggerEventType, target: typeof target === 'string' ? target : undefined });
        }
        const points = getPointsEvaluation(config);
        if (nonScoring && !run.canFinish) {
            res.status(409).json({ success: false, message: "Selesaikan semua tahap wajib terlebih dahulu." });
            return;
        }
        if (nonScoring && !run.outcome) run.dispatch({ event: "scenario_finished" });
        evaluation = points ? { score: run.score, maxScore: points.maximum, outcome: run.outcome } :
            { mode: "non_scoring" as const, outcome: run.outcome };
    }
    const session = completeScenarioSession(req.params.sessionId, evaluation, abandoned ? "abandoned" : "completed");

    if (!session) {
        res.status(404).json({
            success: false,
            message: "Session not found or already completed",
        });
        return;
    }

    res.status(200).json({
        success: true,
        message: "Scenario session completed",
        data: session,
    });
};
