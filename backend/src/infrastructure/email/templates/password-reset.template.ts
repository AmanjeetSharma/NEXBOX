import type { EmailTemplate } from "../email.types.js";

import { emailLayout } from "./email.layout.js";

import { escapeHtml } from "../../../shared/utils/escapeHtml.js";


interface PasswordResetTemplateOptions {
    name: string;
    otp: string;
    expiresInMinutes: number;
}


export const passwordResetTemplate = ({
    name,
    otp,
    expiresInMinutes
}: PasswordResetTemplateOptions): EmailTemplate => {

    const subject = "Reset your password";

    const text = `Hello ${name},\n\nWe received a request to reset your password.\n\nYour password reset code is: ${otp}\n\nThis code expires in ${expiresInMinutes} minutes.\n\nIf you did not request a password reset, you can ignore this email.\n\nDo not share this code with anyone.\n\nNEXBOX`.trim();

    const html = emailLayout({

        title: subject,

        content: `
            <p>Hello ${escapeHtml(name)},</p>

            <p>
                We received a request to reset your password.
                Use the following code to continue.
            </p>

            <div style="
                margin: 24px 0;
                padding: 20px;
                background-color: #f4f4f5;
                border: 1px solid #e4e4e7;
                border-radius: 8px;
                text-align: center;
                font-size: 32px;
                font-weight: bold;
                letter-spacing: 8px;
            ">
                ${escapeHtml(otp)}
            </div>

            <p>
                This code expires in
                <strong>${escapeHtml(String(expiresInMinutes))} minutes.</strong>
            </p>

            <p>
                If you did not request a password reset,
                you can ignore this email.
            </p>

            <p>
                <strong>Do not share this code with anyone.</strong>
            </p>
        `
    });

    return {
        subject,
        text,
        html
    };
};