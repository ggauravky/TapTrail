import { endpoint } from "@/lib/api/gate";
import { linkStats } from "@/lib/api/links";

export const GET = endpoint("read", linkStats);
