export const ROWS_MAX = 500;
/** Rows go to the server as one message, which Next.js limits to 1 MB. */
export const FILE_BYTES_MAX = 600 * 1024;
export const FILE_NAME_MAX = 120;
/** Rows of one step. Small, so a lost connection costs little and no request runs long. */
export const BATCH = 25;
