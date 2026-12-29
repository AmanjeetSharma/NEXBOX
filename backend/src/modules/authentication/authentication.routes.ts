import { Router } from "express";

import {
    authenticationController,
} from "./authentication.controller.js";

import {
    registerSchema,
} from "./authentication.validator.js";

import {
    validate,
} from "../../middlewares/validate.middleware.js";

import {
    authRateLimiter,
    authAccountRateLimiter,
} from "../../middlewares/rate-limit.middleware.js";


const router = Router();


// REGISTRATION

router.post(
    "/register",
    authRateLimiter("register"),
    validate(registerSchema),
    authAccountRateLimiter("register"),
    authenticationController.register
);


export default router;