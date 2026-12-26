import { emailService } from "../../../email/email.service.js";

import { passwordResetTemplate } from "../../../email/templates/password-reset.template.js";

import type { SendEmailResult } from "../../../email/email.types.js";

import type { AuthEmailProcessorInput } from "../email.types.js";


export async function processPasswordReset(
    input: AuthEmailProcessorInput
): Promise<SendEmailResult> {

    const template = passwordResetTemplate({
        name: input.name,
        otp: input.otp,
        expiresInMinutes: input.expiresInMinutes,
    });

    return emailService.send({
        to: input.recipient,
        ...template,
    });
}