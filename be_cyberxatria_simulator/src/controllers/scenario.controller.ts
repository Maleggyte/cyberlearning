import type { Request, Response } from "express";
import {
    SCENARIO_APPS, SCENARIO_CATEGORIES, SCENARIO_EVENTS, SCENARIO_MOBILE_PLATFORMS, SCENARIO_OS_VERSIONS, SCENARIO_OUTCOMES,
    SCENARIO_RISK_CATEGORIES, SCENARIO_SCHEMA_VERSIONS,
    getPointsEvaluation, type ScenarioEvent,
} from "../../shared/scenario";
import { ScenarioRun } from "../../shared/scenarioEngine";
import {
    isObject, MAX_PREVIEW_EVENTS, SCENARIO_ACTION_TYPES, SCENARIO_CONDITION_TYPES, SCENARIO_JSON_SCHEMA, validatePreviewEvents,
} from "../../shared/scenarioValidation";

import {
    getCuratedScenarios,
    getCustomScenarios,
    getScenarioById,
    getScenarioConfigById,
    validateCustomScenario,
} from "../modules/scenarios/scenario.service";

export const getScenarios = (req: Request, res: Response): void => {
    const data = req.query.source === "custom" ? getCustomScenarios() : getCuratedScenarios();

    res.status(200).json({
        success: true,
        total: data.length,
        data,
    });
};

export const getScenarioDetail = (
    req: Request<{ scenarioId: string }>,
    res: Response
): void => {
    const scenario = getScenarioById(req.params.scenarioId);

    if (!scenario) {
        res.status(404).json({
            success: false,
            message: "Scenario not found",
        });
        return;
    }

    res.status(200).json({
        success: true,
        data: scenario,
    });
};

export const getScenarioConfig = (
    req: Request<{ scenarioId: string }>,
    res: Response
): void => {
    const config = getScenarioConfigById(req.params.scenarioId);

    if (!config) {
        res.status(404).json({
            success: false,
            message: "Scenario config not found or invalid",
        });
        return;
    }

    res.status(200).json({
        success: true,
        schema_version: config.schema_version ?? "1.0",
        loaded_at: new Date().toISOString(),
        data: {
            ...config,
            apps_data: {
                ...config.apps_data,
                browser: {
                    ...config.apps_data.browser,
                    pages: Object.fromEntries(Object.entries(config.apps_data.browser.pages).map(([url, page]) => [
                        url, {
                            title: page.title, url: page.url, summary: "", body: "", is_suspicious: page.is_suspicious,
                            risk: page.risk,
                            ...(page.downloads?.some(file => file.risk) && {
                                downloads: page.downloads.filter(file => file.risk).map(({ name, kind, size, modified, risk }) =>
                                    ({ name, kind, size, modified, risk })),
                            }),
                            buttons: page.buttons?.map(({ id }) => ({ id, label: "Tombol latihan" })),
                        },
                    ])),
                },
            },
        },
    });
};

export const validateScenarioPayload = (req: Request, res: Response): void => {
    const result = validateCustomScenario(req.body);

    res.status(result.valid ? 200 : 400).json({
        success: result.valid,
        valid: result.valid,
        errors: result.errors,
        ...(result.valid ? { schema_version: result.config.schema_version ?? "1.0" } : {}),
    });
};

export const getScenarioCapabilities = (_req: Request, res: Response): void => {
    res.json({
        success: true,
        data: {
            schema_versions: SCENARIO_SCHEMA_VERSIONS,
            os_versions: SCENARIO_OS_VERSIONS,
            mobile_platforms: SCENARIO_MOBILE_PLATFORMS,
            categories: SCENARIO_CATEGORIES,
            risk_categories: SCENARIO_RISK_CATEGORIES,
            apps: SCENARIO_APPS,
            events: SCENARIO_EVENTS,
            conditions: SCENARIO_CONDITION_TYPES,
            actions: SCENARIO_ACTION_TYPES,
            outcomes: SCENARIO_OUTCOMES,
            max_preview_events: MAX_PREVIEW_EVENTS,
        },
    });
};

export const getScenarioSchema = (_req: Request, res: Response): void => {
    res.type("application/schema+json").json(SCENARIO_JSON_SCHEMA);
};

export const previewScenario = (req: Request, res: Response): void => {
    const body: unknown = req.body;
    if (!isObject(body)) {
        res.status(400).json({ success: false, errors: ["Request harus berupa objek JSON."] });
        return;
    }

    const { events, errors } = validatePreviewEvents(body.events);
    const hasConfig = Object.hasOwn(body, "config");
    const hasId = Object.hasOwn(body, "scenario_id");
    if (hasConfig === hasId || (hasId && (typeof body.scenario_id !== "string" || !body.scenario_id.trim()))) {
        errors.push("Gunakan salah satu dari config atau scenario_id.");
    }
    if (errors.length) {
        res.status(400).json({ success: false, errors });
        return;
    }

    const validation = hasConfig ? validateCustomScenario(body.config) : undefined;
    if (validation && !validation.valid) {
        res.status(400).json({ success: false, errors: validation.errors });
        return;
    }

    const config = validation?.config ?? getScenarioConfigById(body.scenario_id as string);
    if (!config) {
        res.status(404).json({ success: false, errors: ["Skenario tidak ditemukan."] });
        return;
    }

    const run = new ScenarioRun(config);
    const sequence: ScenarioEvent[] = [{ event: "scenario_started" }, ...events];
    const points = getPointsEvaluation(config);
    const steps = sequence.map(event => {
        const step = run.dispatch(event);
        return {
            ...event,
            ...(points && { score: run.score }),
            awarded_rules: step.awarded_rules,
            effects: [...new Set(step.effects.map(effect => effect.type))],
            ignored: step.ignored,
        };
    });
    res.json({
        success: true,
        schema_version: config.schema_version ?? "1.0",
        data: {
            ...(config.evaluation && { mode: config.evaluation.mode }),
            ...(!points && { completed_steps: run.completedSteps, can_finish: run.canFinish }),
            ...(points && { score: run.score, max_score: points.maximum, passing_score: points.threshold }),
            flags: Object.fromEntries(run.flags),
            outcome: run.outcome,
            steps,
        },
    });
};
