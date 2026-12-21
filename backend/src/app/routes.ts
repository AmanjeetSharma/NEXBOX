import { Router, type RequestHandler } from "express";
import { checkReadiness } from "./lifecycle/health-check.js";

const router = Router();

router.get("/health/live", (_req, res) => { // Liveness probe endpoint: for checking if the application is running and responsive
    res.status(200).json({
        success: true,
        message: "NEXBOX API is alive",
        timestamp: new Date().toISOString()
    });
});

const readinessHandler: RequestHandler = async (_req, res) => {

    const health = await checkReadiness();

    res.status(health.healthy ? 200 : 503).json({
        success: health.healthy,

        message: health.healthy ? "NEXBOX API is healthy" : "Service unavailable",

        services: health.services,

        timestamp: health.timestamp
    });
};

router.get("/health/ready", readinessHandler);

export default router;