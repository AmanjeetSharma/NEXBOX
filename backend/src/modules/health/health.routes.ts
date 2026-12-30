import { Router, type RequestHandler } from "express";
import { checkReadiness } from "../../app/lifecycle/health-check.js";

const router = Router();


// Liveness Probe Checks whether the application process is running.
router.get("/live", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "NEXBOX API is alive",
        timestamp: new Date().toISOString()
    });
});

const readinessHandler: RequestHandler = async (_req, res, next) => {
    try {
        const health = await checkReadiness();

        res.status(health.healthy ? 200 : 503).json({
            success: health.healthy,
            message: health.healthy
                ? "NEXBOX API is healthy"
                : "Service unavailable",
            services: health.services,
            timestamp: health.timestamp
        });
    } catch (error) {
        next(error);
    }
};

// Readiness Probe Checks whether the application is ready to receive traffic.
router.get("/ready", readinessHandler);

export default router;