import "server-only";

import { sessionAPIOrigin } from "./config";

export type SessionResult = "active" | "denied" | "expired" | "unavailable";

async function request(path: string, method: "GET" | "POST", token: string) {
  return fetch(new URL(path, sessionAPIOrigin()), {
    method,
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5_000),
  });
}

async function result(response: Response, successCodes: readonly number[]): Promise<SessionResult> {
  if (successCodes.includes(response.status)) {
    const session = await response.json();
    if (typeof session?.user?.id === "string" && session.user.id &&
        typeof session?.workspace?.id === "string" && session.workspace.id &&
        session.workspace.kind === "personal" && session.workspace.role === "owner") {
      return "active";
    }
  }
  if (response.status === 401) return "expired";
  if (response.status === 403) return "denied";
  return "unavailable";
}

export async function bootstrapWorkspace(token: string): Promise<SessionResult> {
  if (!token) return "expired";
  try {
    return await result(await request("/api/v1/session/bootstrap", "POST", token), [200, 201]);
  } catch {
    return "unavailable";
  }
}

export async function lookupWorkspace(token: string): Promise<SessionResult> {
  try {
    const response = await request("/api/v1/session", "GET", token);
    if (response.status === 409 && (await response.json())?.code === "SESSION_NOT_PROVISIONED") {
      return bootstrapWorkspace(token);
    }
    return await result(response, [200]);
  } catch {
    return "unavailable";
  }
}
