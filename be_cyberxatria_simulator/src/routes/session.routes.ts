
import { Router } from "express";

import {
    getScenarios,
    getScenarioDetail,
} from "../controllers/scenario.controller";

import {
    startSession,
    getSession,
    completeSession,
} from "../controllers/session.controller";

const router = Router();

// Session routes
router.post("/:scenarioId/start", startSession);
router.get("/sessions/:sessionId", getSession);
router.post("/sessions/:sessionId/complete", completeSession);

// Scenario routes
router.get("/", getScenarios);
router.get("/:scenarioId", getScenarioDetail);

export default router;

import {
    createActivity,
    getActivities,
} from "../controllers/activity.controller";

router.post("/sessions/:sessionId/activities", createActivity);
router.get("/sessions/:sessionId/activities", getActivities);