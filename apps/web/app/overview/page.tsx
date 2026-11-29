import { redirect } from "next/navigation";
import { getAuth } from "../../lib/auth0";
import { lookupWorkspace } from "../../lib/session-api";

export const dynamic = "force-dynamic";

export default async function Overview() {
  let session;
  try {
    session = await getAuth().client.getSession();
  } catch {
    redirect("/?notice=unavailable");
  }
  if (!session) redirect("/?notice=expired");
  const status = await lookupWorkspace(session.tokenSet.accessToken);
  if (status !== "active") redirect(`/?notice=${status}`);

  return (
    <>
      <header className="bar">
        <span className="brand">FinSight</span>
        <form method="post" action="/auth/sign-out">
          <button className="secondary" type="submit">Sign out</button>
        </form>
      </header>
      <main className="workspace">
        <h1>Overview</h1>
        <section className="panel" aria-labelledby="empty-title">
          <h2 id="empty-title">Your workspace is ready</h2>
          <p>No financial records yet.</p>
        </section>
      </main>
    </>
  );
}
