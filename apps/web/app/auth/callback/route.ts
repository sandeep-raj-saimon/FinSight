import { type NextRequest } from "next/server";
import { authRedirect, getAuth } from "../../../lib/auth0";

export async function GET(request: NextRequest) {
  try {
    const response = await getAuth().client.middleware(request);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    return authRedirect("/?notice=unavailable");
  }
}
