import { Router } from "express";
import healthRoutes from "../modules/health/health.routes.js"
import authenticationRoutes from "../modules/authentication/authentication.routes.js";

const router = Router();

router.use("/health", healthRoutes)
router.use("/auth", authenticationRoutes)

export default router;