import { notFound } from "next/navigation";
import { isDemoMode } from "../../lib/demo-mode";
import { DemoPreview } from "./preview";

export const dynamic = "force-dynamic";
export const metadata = { title: "FinSight | Demo mode" };

export default function DemoPage() {
  if (!isDemoMode()) notFound();

  return <DemoPreview />;
}
