import type { Request, Response } from "express";
import { authorizeSession, getSessionBrowserConfig } from "../modules/scenarios/session.service";
import { parseScenarioUrl } from "../../shared/scenarioUrl";
import { commandCategories, commandResults } from "../../shared/terminalActivity";
import { SCENARIO_EVENTS, tracksScenarioActions, type ScenarioConfig, type TriggerEventType } from "../../shared/scenario";
import { ScenarioRun } from "../../shared/scenarioEngine";

const targetValidators = new WeakMap<ScenarioConfig, ScenarioRun>();

import {
    activityEventTypes,
    type ActivityEventType,
} from "../modules/scenarios/activity.types";

import {
    recordActivity,
    getSessionActivities,
} from "../modules/scenarios/activity.service";

interface ActivityRequestBody {
    eventType?: string;
    eventId?: string;
    metadata?: { application?: string; tabId?: number; url?: string; command?: string; category?: string; result?: string; risky?: boolean; durationMs?: number; target?: string; scenarioAction?: boolean };
}

export const createActivity = (
    req: Request<{ sessionId: string }, object, ActivityRequestBody>,
    res: Response
): void => {
    const { sessionId } = req.params;
    const access = authorizeSession(sessionId, req.get("Authorization"));
    if (access.status !== 200) {
        res.status(access.status).json({ success: false, message: "Session access denied" });
        return;
    }
    const { eventType, metadata, eventId } = req.body ?? {};

    if (
        typeof eventType !== "string" ||
        !activityEventTypes.includes(eventType as ActivityEventType)
    ) {
        res.status(400).json({
            success: false,
            message: "Invalid activity event type",
        });
        return;
    }

    if (
        metadata !== undefined &&
        (
            typeof metadata !== "object" ||
            metadata === null ||
            Array.isArray(metadata)
        )
    ) {
        res.status(400).json({
            success: false,
            message: "Metadata must be an object",
        });
        return;
    }

    if (eventId !== undefined && (typeof eventId !== "string" || !/^[a-f0-9-]{36}$/i.test(eventId))) {
        res.status(400).json({ success: false, message: "Invalid event ID" });
        return;
    }
    const address = typeof metadata?.url === "string" && metadata.url.length <= 2048 ? parseScenarioUrl(metadata.url) : null;
    const details: Record<string, string | number | boolean> = {};
    if (typeof metadata?.application === "string" && /^[a-z_-]{1,24}$/.test(metadata.application)) details.application = metadata.application;
    if (typeof metadata?.tabId === "number" && Number.isSafeInteger(metadata.tabId)) details.tabId = metadata.tabId;
    if (address) details.url = address.origin;
    const terminalAction = eventType === 'terminal_command' && details.application === 'terminal' && metadata?.scenarioAction === true;
    if (details.application === 'scenario' || terminalAction) {
        const config = getSessionBrowserConfig(access.session);
        if (!config || !tracksScenarioActions(config) || !SCENARIO_EVENTS.includes(eventType as TriggerEventType)) {
            res.status(400).json({ success: false, message: "Invalid LAB event" });
            return;
        }
        if (terminalAction) details.scenarioAction = true;
        if (typeof metadata?.target === 'string' && metadata.target.length <= 240) {
            let validator = targetValidators.get(config);
            if (!validator) {
                validator = new ScenarioRun(config);
                targetValidators.set(config, validator);
            }
            const target = validator.trackedTarget({ event: eventType as TriggerEventType, target: metadata.target });
            if (target) details.target = target;
        }
        if (eventType === 'button_clicked' && !details.target) {
            res.status(400).json({ success: false, message: "Unknown scenario button" });
            return;
        }
    }
    if (eventType === 'terminal_command' && metadata?.application === 'terminal') {
        if (typeof metadata.command === 'string' && /^[a-z\d_-]{1,32}$/.test(metadata.command)) details.command = metadata.command;
        if (commandCategories.some(value => value === metadata.category)) details.category = metadata.category!;
        if (commandResults.some(value => value === metadata.result)) details.result = metadata.result!;
        if (typeof metadata.risky === 'boolean') details.risky = metadata.risky;
        if (Number.isSafeInteger(metadata.durationMs) && metadata.durationMs! >= 0 && metadata.durationMs! <= 120000) details.durationMs = metadata.durationMs!;
    }

    const activity = recordActivity(
        sessionId,
        eventType as ActivityEventType,
        details,
        eventId,
    );

    if (!activity) {
        res.status(404).json({
            success: false,
            message: "Session not found or not in progress",
        });
        return;
    }

    res.status(201).json({
        success: true,
        message: "Activity recorded successfully",
        data: activity,
    });
};

export const getActivities = (
    req: Request<{ sessionId: string }>,
    res: Response
): void => {
    const access = authorizeSession(req.params.sessionId, req.get("Authorization"), false);
    if (access.status !== 200) {
        res.status(access.status).json({ success: false, message: "Session access denied" });
        return;
    }
    res.set("Cache-Control", "no-store");
    const activities = getSessionActivities(req.params.sessionId);

    if (!activities) {
        res.status(404).json({
            success: false,
            message: "Session not found",
        });
        return;
    }

    res.status(200).json({
        success: true,
        data: activities,
    });
};
