import { checkAddress } from "@/lib/links/address";
import type { Checked } from "@/lib/links/code";
import { isPrivateHost } from "@/lib/links/private-host";

/** Accepts only plain http and https addresses that lead away from TapTrail. */
export const checkDestination = (input: string, ownHosts: string[]): Checked => checkAddress(input, ownHosts, isPrivateHost);
