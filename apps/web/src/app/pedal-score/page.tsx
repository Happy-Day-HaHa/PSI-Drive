import type { Metadata } from "next";
import { Suspense } from "react";
import { ScorePage } from "@/components/vision/ScorePage";

export const metadata: Metadata = { title: "PSI Score | PSI Studio" };

export default function Page() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-slate-400">불러오는 중…</p>}>
      <ScorePage />
    </Suspense>
  );
}
