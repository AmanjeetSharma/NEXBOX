import { CleanupJobNames } from "../queue.constants.js";


export type CleanupJobName =
    typeof CleanupJobNames[keyof typeof CleanupJobNames];

export type CleanupJobData = Record<string, never>;

export interface CleanupJobResult {
    scanned: number;
    deleted: number;
}