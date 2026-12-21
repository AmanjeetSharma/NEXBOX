import { escapeHtml } from "../../../shared/utils/escapeHtml.js";

interface EmailLayoutOptions {
    title: string;
    content: string;
}

export const emailLayout = ({
    title,
    content
}: EmailLayoutOptions): string => {

    return `
        <!DOCTYPE html>
        <html lang="en">

        <head>
            <meta charset="UTF-8">
            <meta name="viewport"
                  content="width=device-width, initial-scale=1.0">

            <title>${escapeHtml(title)}</title>
        </head>

        <body style="
            margin: 0;
            padding: 24px;
            background-color: #f4f4f5;
            font-family: Arial, sans-serif;
            color: #18181b;
        ">

            <div style="
                max-width: 560px;
                margin: 0 auto;
                background-color: #ffffff;
                border: 1px solid #e4e4e7;
                border-radius: 12px;
                overflow: hidden;
            ">

                <div style="
                    background-color: #18181b;
                    color: #ffffff;
                    padding: 24px;
                    text-align: center;
                ">
                    <h1 style="margin: 0; font-size: 24px;">
                        NEXBOX
                    </h1>
                </div>

                <div style="padding: 32px; line-height: 1.6;">

                    <h2 style="margin-top: 0;">
                        ${escapeHtml(title)}
                    </h2>

                    ${content}

                </div>

                <div style="
                    padding: 24px;
                    background-color: #fafafa;
                    border-top: 1px solid #e4e4e7;
                    text-align: center;
                    font-size: 12px;
                    color: #71717a;
                ">
                    <p>
                        This is an automated security email.
                        Please do not reply.
                    </p>

                    <p>
                        &copy; ${new Date().getFullYear()} NEXBOX. All rights reserved.
                    </p>
                </div>

            </div>

        </body>
        </html>
    `;
};