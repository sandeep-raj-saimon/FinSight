export function isDemoMode(): boolean {
  return process.env.FINSIGHT_DEMO_MODE === "true";
}
