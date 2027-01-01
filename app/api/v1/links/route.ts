import { endpoint } from "@/lib/api/gate";
import { createLink, listLinks } from "@/lib/api/links";

export const GET = endpoint("read", listLinks);
export const POST = endpoint("write", createLink);
