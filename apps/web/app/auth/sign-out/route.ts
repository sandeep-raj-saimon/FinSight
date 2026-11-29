import { type NextRequest } from "next/server";
import { authRedirect, getAuth, sessionCookie } from "../../../lib/auth0";
import { appOrigin } from "../../../lib/config";

export async function POST(request: NextRequest) {
  const origin = appOrigin();
  if (request.headers.get("origin") !== origin) {
    return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const { client, store } = getAuth();
    await store.withSessionLock(
      () => client.getSession(request),
      () => store.deleteCurrent(),
    );
    const response = authRedirect("/?notice=signed-out");
    response.cookies.set(sessionCookie, "", {
      maxAge: 0,
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: origin.startsWith("https:"),
    });
    return response;
  } catch {
    return authRedirect("/?notice=sign-out-failed");
  }
}
