import { endpoint } from "@/lib/api/gate";
import { listCampaigns } from "@/lib/api/links";

export const GET = endpoint("read", listCampaigns);
