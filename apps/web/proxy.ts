import { AccessTokenError, AccessTokenErrorCode } from "@auth0/nextjs-auth0/errors";
import { type NextRequest } from "next/server";
import { authRedirect, getAuth } from "./lib/auth0";

export async function proxy(request: NextRequest) {
  try {
    const { client, store } = getAuth();
    const response = await store.withSessionLock(
      () => client.getSession(request),
      async () => {
        if (!(await client.getSession(request))) return null;

        // Roll the cookie and persist any refreshed token through the same
        // writable response while holding the lock for the stored session ID.
        const response = await client.middleware(request);
        try {
          await client.getAccessToken(request, response);
          return response;
        } catch (error) {
          if (error instanceof AccessTokenError && (
            error.code === AccessTokenErrorCode.MISSING_SESSION ||
            error.code === AccessTokenErrorCode.SESSION_EXPIRED ||
            error.code === AccessTokenErrorCode.MISSING_REFRESH_TOKEN ||
            error.cause?.code === "invalid_grant"
          )) return null;
          throw error;
        }
      },
    );
    if (!response) return authRedirect("/?notice=expired");
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch {
    return authRedirect("/?notice=unavailable");
  }
}

export const config = { matcher: ["/overview"] };
