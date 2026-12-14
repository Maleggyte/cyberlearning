import { Router } from "express";

import healthRoutes from "./health.routes";
import scenarioRoutes from "./scenario.routes";

const router = Router();

router.use(healthRoutes);
router.use("/scenarios", scenarioRoutes);

export default router;