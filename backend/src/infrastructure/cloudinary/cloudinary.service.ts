import sharp from "sharp";

import type { UploadApiResponse } from "cloudinary";

import { logger } from "../../app/config/logger.js";

import {
    cloudinary,
    CLOUDINARY_FOLDERS,
} from "./cloudinary.config.js";


const log = logger.child({ module: "cloudinary.service" });

const ALLOWED_IMAGE_FORMATS = new Set([
    "jpeg",
    "png",
    "webp",
]);

const AVATAR_CONFIG = {
    WIDTH: 400,
    HEIGHT: 400,
    QUALITY: 80,
    MAX_INPUT_PIXELS: 25_000_000,
} as const;


export interface CloudinaryUploadResult {
    url: string;
    publicId: string;
}


export const cloudinaryService = {

    async uploadAvatar(
        buffer: Buffer
    ): Promise<CloudinaryUploadResult> {

        // 1. Validate actual image format

        const image = sharp(buffer, {
            limitInputPixels: AVATAR_CONFIG.MAX_INPUT_PIXELS,
        });

        const metadata = await image.metadata();

        if (
            !metadata.format ||
            !ALLOWED_IMAGE_FORMATS.has(metadata.format)
        ) {
            throw new Error("Unsupported image format");
        }

        if ((metadata.pages ?? 1) > 1) {
            throw new Error("Animated images are not supported");
        }


        // 2. Resize and optimize image

        const optimizedBuffer = await image
            .rotate()
            .resize({
                width: AVATAR_CONFIG.WIDTH,
                height: AVATAR_CONFIG.HEIGHT,
                fit: "cover",
            })
            .webp({
                quality: AVATAR_CONFIG.QUALITY,
            })
            .toBuffer();


        // 3. Upload optimized image

        const result = await new Promise<UploadApiResponse>(
            (resolve, reject) => {

                const stream = cloudinary.uploader.upload_stream(
                    {
                        folder: CLOUDINARY_FOLDERS.AVATARS,
                        resource_type: "image",
                        overwrite: false,
                    },
                    (error, result) => {

                        if (error) {
                            return reject(error);
                        }

                        if (!result) {
                            return reject(
                                new Error("Cloudinary upload returned no result")
                            );
                        }

                        resolve(result);
                    }
                );

                stream.once("error", reject);

                stream.end(optimizedBuffer);
            }
        );


        log.info(
            {
                publicId: result.public_id,
                originalSize: buffer.length,
                optimizedSize: optimizedBuffer.length,
            },
            "Avatar uploaded to Cloudinary"
        );


        return {
            url: result.secure_url,
            publicId: result.public_id,
        };
    },


    async delete(publicId: string): Promise<void> {

        const result = await cloudinary.uploader.destroy(
            publicId,
            {
                resource_type: "image",
                invalidate: true,
            }
        );

        if (
            result.result !== "ok" &&
            result.result !== "not found"
        ) {
            throw new Error("Cloudinary asset deletion failed");
        }

        log.info(
            { publicId },
            "Cloudinary asset deleted or already absent"
        );
    },
};