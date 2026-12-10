import type { Metadata } from "next";
import { ScoreGuidePage } from "@/components/ScoreGuidePage";

export const metadata: Metadata = { title: "점수 기준 | PSI Studio" };

export default function Page() {
  return <ScoreGuidePage />;
}
