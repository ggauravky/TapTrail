import "server-only";
import QRCode from "qrcode";
import { shortUrl } from "@/lib/links/short-url";
import { QR_SOURCE, taggedUrl } from "@/lib/links/source";

const options = { errorCorrectionLevel: "M", margin: 4 } as const;
/** The tag counts scans apart from clicks. Codes printed before it existed still work. */
const address = (code: string) => taggedUrl(shortUrl(code), QR_SOURCE);

export const qrPng = (code: string) => QRCode.toBuffer(address(code), { ...options, type: "png", width: 1024 });
export const qrSvg = (code: string) => QRCode.toString(address(code), { ...options, type: "svg" });
