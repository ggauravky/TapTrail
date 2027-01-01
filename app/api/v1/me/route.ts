import { endpoint } from "@/lib/api/gate";
import { readMe } from "@/lib/api/links";

export const GET = endpoint("read", readMe);
