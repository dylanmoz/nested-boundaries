import { createLogger } from "@/modules/logger";
import { parseToken } from "./lib/token";

export interface Session {
  userId: string;
  region: string;
}

const log = createLogger("auth");

export function authenticate(token: string): Session | null {
  const parsed = parseToken(token);
  if (parsed === null) {
    log.error("rejected malformed token");
    return null;
  }
  return { userId: parsed.subject, region: parsed.region };
}
