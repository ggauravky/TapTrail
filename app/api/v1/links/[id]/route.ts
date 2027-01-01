import { endpoint } from "@/lib/api/gate";
import { deleteLink, readLink, updateLink } from "@/lib/api/links";

export const GET = endpoint("read", readLink);
export const PATCH = endpoint("write", updateLink);
export const DELETE = endpoint("write", deleteLink);
