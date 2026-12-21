import type {
    Request,
    Response,
    NextFunction
} from "express";
import { ApiError } from "../shared/errors/ApiError.js";

export const notFoundHandler = (
    req: Request,
    _res: Response,
    next: NextFunction
): void => {
    next(
        new ApiError(404, `Route ${req.method} ${req.originalUrl} not found`)
    );
};