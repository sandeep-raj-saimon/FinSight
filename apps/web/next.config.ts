import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_SERVER } from "next/constants";
import { webConfig } from "./lib/config";

export default function configure(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_SERVER) webConfig();
  // Auth0 sends an authorization code in the callback query string.
  return { agentRules: false, logging: { incomingRequests: false } };
}
