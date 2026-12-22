import "server-only";
import { env } from "@/lib/env";

export function shortUrl(code: string): string {
  return new URL(`/${code}`, env().NEXT_PUBLIC_APP_URL).href;
}

export const appHost = () => new URL(env().NEXT_PUBLIC_APP_URL).host;
