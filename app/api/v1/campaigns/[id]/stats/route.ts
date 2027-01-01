import { endpoint } from "@/lib/api/gate";
import { readCampaignStats } from "@/lib/api/links";

export const GET = endpoint("read", readCampaignStats);
