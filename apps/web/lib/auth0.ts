import "server-only";
import { Auth0Client } from "@auth0/nextjs-auth0/server";
import { NextResponse } from "next/server";
import { appOrigin, webConfig } from "./config";
import { bootstrapWorkspace } from "./session-api";
import { PostgresSessionStore, SESSION_IDLE_SECONDS, SESSION_MAX_SECONDS } from "./session-store";

export const sessionCookie = "finsight-session";

export function authRedirect(path: string) {
  return NextResponse.redirect(new URL(path, appOrigin()), {
    status: 303,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

let auth: { client: Auth0Client; store: PostgresSessionStore } | undefined;

export function getAuth() {
  if (auth) return auth;

  const config = webConfig();
  const store = new PostgresSessionStore(config.databaseURL, config.databaseKey);
  const client = new Auth0Client({
    domain: config.domain,
    allowInsecureRequests: config.localFixture,
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    secret: config.auth0Secret,
    appBaseUrl: config.appBaseUrl,
    authorizationParameters: {
      audience: config.audience,
      scope: "openid offline_access read:session write:session",
    },
    enableAccessTokenEndpoint: false,
    signInReturnToPath: "/overview",
    sessionStore: store,
    session: {
      rolling: true,
      inactivityDuration: SESSION_IDLE_SECONDS,
      absoluteDuration: SESSION_MAX_SECONDS,
      cookie: {
        name: sessionCookie,
        path: "/",
        sameSite: "lax",
        secure: config.appBaseUrl.startsWith("https:"),
      },
    },
    async onCallback(error, _context, session) {
      if (error || !session) return authRedirect("/?notice=callback");
      const result = await bootstrapWorkspace(session.tokenSet.accessToken);
      return authRedirect(result === "active" ? "/overview" : `/?notice=${result}`);
    },
  });

  auth = { client, store };
  return auth;
}
