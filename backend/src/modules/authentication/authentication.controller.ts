import type { Request, Response } from "express";

import { authenticationService } from "./authentication.service.js";
import type { RegisterDto } from "./dto/register.dto.js";

import { ApiResponse } from "../../shared/utils/ApiResponse.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";

import {
    extractAuditContext,
} from "../../infrastructure/audit/audit.context.js";


const register = asyncHandler(
    async (req: Request, res: Response) => {

        const input = res.locals.validated.body as RegisterDto;

        const context = extractAuditContext(req);

        await authenticationService.register(input, context);

        return res.status(202).json(
            new ApiResponse(
                202,
                null,
                "If registration is successful, a verification email will be sent."
            )
        );
    }
);


export const authenticationController = {
    register,
};