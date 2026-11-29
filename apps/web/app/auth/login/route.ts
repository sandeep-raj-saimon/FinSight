import { type NextRequest } from "next/server";
import { authRedirect, getAuth } from "../../../lib/auth0";

export async function GET(request: NextRequest) {
  try {
    const { client } = getAuth();
    const loginRequest = new Request(new URL("/auth/login", request.url), request);
    const response = await client.middleware(loginRequest);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return authRedirect("/?notice=unavailable");
  }
}
