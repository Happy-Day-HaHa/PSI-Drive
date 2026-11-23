"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function AnalysisRedirect() {
  const router = useRouter();
  useEffect(() => router.replace("/camera"), [router]);
  return (
    <p className="p-6 text-sm text-muted">
      페달 영상 분석 화면으로 이동합니다. 이동하지 않으면 <Link href="/camera" className="font-bold text-brand">여기</Link>를 누르세요.
    </p>
  );
}
