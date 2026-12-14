import { Router } from "express";
import { navigateBrowser } from "../controllers/browser.controller";

import {
    getScenarios,
    getScenarioDetail,
    getScenarioConfig,
    getScenarioCapabilities,
    getScenarioSchema,
    previewScenario,
    validateScenarioPayload,
} from "../controllers/scenario.controller";

import {
    startSession,
    startPreview,
    getSession,
    completeSession,
} from "../controllers/session.controller";

import {
    createActivity,
    getActivities,
} from "../controllers/activity.controller";

const router = Router();

// Scenario routes
router.get("/", getScenarios);
router.get("/capabilities", getScenarioCapabilities);
router.get("/schema", getScenarioSchema);
router.post("/validate", validateScenarioPayload);
router.post("/preview", previewScenario);
router.get("/:scenarioId", getScenarioDetail);
router.get("/:scenarioId/config", getScenarioConfig);

// Session routes
router.post("/:scenarioId/start", startSession);
router.post("/sessions/preview", startPreview);
router.get("/sessions/:sessionId", getSession);
router.post("/sessions/:sessionId/complete", completeSession);
router.post("/sessions/:sessionId/browser/navigate", navigateBrowser);

// Activity routes
router.post("/sessions/:sessionId/activities", createActivity);
router.get("/sessions/:sessionId/activities", getActivities);

export default router;
