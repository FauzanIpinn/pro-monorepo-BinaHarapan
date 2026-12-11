import { Suspense } from "react";
import type { Metadata } from "next";
import { TreasurerDashboardClient } from "@/components/treasurer/TreasurerDashboardClient";

export const metadata: Metadata = {
  title: "Monitoring Bendahara",
};

function TreasurerLoadingFallback() {
  return (
    <div className="space-y-6">
      <div className="h-14 animate-pulse rounded-xl bg-surface-subtle" />
      <div className="h-44 animate-pulse rounded-2xl bg-surface-subtle" />
      <div className="h-96 animate-pulse rounded-2xl bg-surface-subtle" />
    </div>
  );
}

export default function TreasurerDashboardPage() {
  return (
    <Suspense fallback={<TreasurerLoadingFallback />}>
      <TreasurerDashboardClient />
    </Suspense>
  );
}
