import { redirect } from "next/navigation";
import { isDemoMode } from "../lib/demo-mode";

const notices: Record<string, string> = {
  callback: "Sign-in could not be completed. Please try again.",
  denied: "You do not have access to this workspace.",
  expired: "Sign in to open your workspace.",
  unavailable: "Your workspace is temporarily unavailable.",
  "signed-out": "You are signed out.",
  "sign-out-failed": "Sign-out could not be completed. Try again.",
};

export default async function SignIn({ searchParams }: {
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const { notice } = await searchParams;
  if (isDemoMode()) redirect("/demo");
  const message = typeof notice === "string" && Object.hasOwn(notices, notice) ? notices[notice] : undefined;
  const canSignOut = notice === "denied" || notice === "unavailable" || notice === "sign-out-failed";

  return (
    <main className="welcome">
      <div className="panel">
        <p className="brand">FinSight</p>
        <h1>Your financial workspace</h1>
        <p>Sign in or create an account to open your personal workspace.</p>
        {message && <p className="notice" role="status">{message}</p>}
        <div className="actions">
          <a className="button" href="/auth/login">Sign in</a>
          {notice === "unavailable" && <a className="retry" href="/overview">Return to workspace</a>}
          {canSignOut && <form action="/auth/sign-out" method="post">
            <button className="button secondary" type="submit">Sign out</button>
          </form>}
        </div>
      </div>
    </main>
  );
}
