import { v2 as cloudinary } from "cloudinary";
import { env } from "../../app/config/env.js";


cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
});


const ROOT_FOLDER = "NEXBOX";


export const CLOUDINARY_FOLDERS = {
    ROOT: ROOT_FOLDER,
    AVATARS: `${ROOT_FOLDER}/users/avatars`,
} as const;


export { cloudinary };