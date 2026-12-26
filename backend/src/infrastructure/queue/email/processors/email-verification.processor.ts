import { emailService } from "../../../email/email.service.js";

import { emailVerificationTemplate } from "../../../email/templates/email-verification.template.js";

import type { SendEmailResult } from "../../../email/email.types.js";

import type { AuthEmailProcessorInput } from "../email.types.js";


export async function processEmailVerification(
    input: AuthEmailProcessorInput
): Promise<SendEmailResult> {

    const template = emailVerificationTemplate({
        name: input.name,
        otp: input.otp,
        expiresInMinutes: input.expiresInMinutes,
    });

    return emailService.send({
        to: input.recipient,
        ...template,
    });
}