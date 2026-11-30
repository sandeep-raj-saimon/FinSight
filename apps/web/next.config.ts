import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_SERVER } from "next/constants";
import { webConfig } from "./lib/config";
import { isDemoMode } from "./lib/demo-mode";

export default function configure(phase: string): NextConfig {
  const isServer = phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_SERVER;
  if (isServer && !isDemoMode()) webConfig();
  // Auth0 sends an authorization code in the callback query string.
  return { agentRules: false, logging: { incomingRequests: false } };
}
