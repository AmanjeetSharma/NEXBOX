import multer from "multer";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

const ALLOWED_IMAGE_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
]);

export const upload = multer({

    storage: multer.memoryStorage(),

    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 1,
    },

    fileFilter: (_req, file, cb) => {

        if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
            return cb(new Error("Only JPEG, PNG and WebP images are allowed"));
        }

        cb(null, true);
    },
});