import type { Request, Response } from "express";

import { authenticationService } from "./authentication.service.js";
import type {
    RegisterDto,
    VerifyEmailDto,
    ResendOtpDto,
} from "./dto/register.dto.js";

import { ApiResponse } from "../../shared/utils/ApiResponse.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";

import {
    extractAuditContext,
} from "../../infrastructure/audit/audit.context.js";


const register = asyncHandler(
    async (req: Request, res: Response) => {

        const input = res.locals.validated.body as RegisterDto;

        const context = extractAuditContext(req);

        const result = await authenticationService.register(
            input,
            context
        );


        if (result === "CREATED") {

            return res.status(201).json(
                new ApiResponse(
                    201,
                    null,
                    "Registration successful. Please verify your email."
                )
            );
        }


        return res.status(202).json(
            new ApiResponse(
                202,
                null,
                "A new verification email has been requested."
            )
        );
    }
);

const verifyEmail = asyncHandler(
    async (req: Request, res: Response) => {

        const input = res.locals.validated.body as VerifyEmailDto;

        const context = extractAuditContext(req);

        const result = await authenticationService.verifyEmail(
            input,
            context
        );

        return res.status(200).json(
            new ApiResponse(
                200,
                null,
                result === "VERIFIED"
                    ? "Email verified successfully"
                    : "Email is already verified"
            )
        );
    }
);


const resendOtp = asyncHandler(
    async (req: Request, res: Response) => {

        const input = res.locals.validated.body as ResendOtpDto;

        const context = extractAuditContext(req);

        await authenticationService.resendOtp(
            input,
            context
        );

        return res.status(202).json(
            new ApiResponse(
                202,
                null,
                "A new verification email has been requested."
            )
        );
    }
);


export const authenticationController = {
    register,
    verifyEmail,
    resendOtp,
};