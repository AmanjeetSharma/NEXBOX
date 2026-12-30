import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import { env } from "../app/config/env.js";
import routes from "./routes.js";

import { requestIdMiddleware } from "../middlewares/request-id.middleware.js";
import { httpLoggerMiddleware } from "../middlewares/http-logger.middleware.js";
import { errorHandler } from "../middlewares/error.middleware.js";
import { notFoundHandler } from "../middlewares/notFound.middleware.js";
import { globalRateLimiter } from "../middlewares/rate-limit.middleware.js";

const app: Express = express();

app.use(requestIdMiddleware);
app.use(httpLoggerMiddleware);

app.use(helmet());

app.use(
    cors({
        origin: env.CLIENT_ORIGIN,
        credentials: true,
        exposedHeaders: ["X-Request-ID"],
    })
);

app.use(globalRateLimiter)

app.use(express.json({ limit: "16kb" }));

app.use(express.urlencoded({
    extended: true,
    limit: "16kb",
    parameterLimit: 100
}));

app.use(cookieParser());

app.use("/api/v1", routes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;