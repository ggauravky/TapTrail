/** Limits for image links, shared by the form and the server. */
export const IMAGE_BYTES = 4 * 1024 * 1024;
export const IMAGE_SIDE = 2000;
/** What a browser may still open and shrink. */
export const FILE_BYTES = 25 * 1024 * 1024;
export const IMAGES_PER_USER = 100;
export const TITLE_MAX = 100;
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";

/** Without the three Cloudinary settings, the option is not offered at all. */
export const imagesOn = () =>
  Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
