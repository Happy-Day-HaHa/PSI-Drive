"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useWidth } from "@/components/useWidth";
import { SessionStates, useSessionView } from "@/components/vision/VisionPage";
import { Card, CardTitle, Notice, ServerGate, VisionShell } from "@/components/vision/VisionShell";
import { visionApi } from "@/lib/vision/api";
import { COMPONENT_LABELS, dateTime } from "@/lib/vision/format";
import type { Analysis, Score, Session } from "@/lib/vision/types";

function scoreColor(value: number | null) {
  if (value === null) return "#64748b";
  if (value >= 80) return "#22c55e";
  if (value >= 60) return "#fbbf24";
  return "#ef4444";
}

function Ring({ value }: { value: number | null }) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg viewBox="0 0 160 160" className="size-40 shrink-0" role="img" aria-label={value === null ? "점수 없음" : `100점 만점에 ${value}점`}>
      <circle cx={80} cy={80} r={radius} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={12} />
      {value !== null && <circle cx={80} cy={80} r={radius} fill="none" stroke={scoreColor(value)} strokeWidth={12} strokeLinecap="round" strokeDasharray={`${(value / 100) * circumference} ${circumference}`} transform="rotate(-90 80 80)" />}
      <text x={80} y={value === null ? 86 : 90} textAnchor="middle" className="fill-white text-[34px] font-black">{value === null ? "–" : Math.round(value)}</text>
      {value === null && <text x={80} y={108} textAnchor="middle" className="fill-slate-400 text-[11px]">데이터 부족</text>}
    </svg>
  );
}

function ScoreCard({ score }: { score: Score }) {
  return (
    <Card>
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        <Ring value={score.overall} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold tracking-[.12em] text-amber-300 uppercase">{score.kind === "experiment" ? "Experiment" : "Driving video"} · {score.config_version}</p>
          <h2 className="mt-1 text-xl font-bold text-white">{score.label}</h2>
          {score.available ? (
            <p className="mt-1 text-sm text-slate-300">아래 항목 점수를 가중치로 합산했습니다.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm text-amber-200">{score.reasons.map((reason) => <li key={reason}>⚠ {reason}</li>)}</ul>
          )}
          {score.protocol && <p className="mt-2 text-xs text-slate-400">실험 지시: 가속 → 브레이크 → 가속 {score.protocol.repetitions}회 반복 (방문 순서 {score.protocol.expected.length}개)</p>}
          <p className="mt-2 text-xs text-slate-500">반응시간: {score.reaction_time.reason}</p>
        </div>
      </div>
      <div className="mt-6 space-y-4">
        {Object.entries(score.components).map(([key, item]) => (
          <div key={key}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-bold text-white">{COMPONENT_LABELS[key] ?? key} <span className="text-xs font-normal text-slate-500">가중치 {item.weight}%</span></p>
              <p className="text-lg font-black tabular-nums" style={{ color: scoreColor(item.score) }}>{item.score === null ? "측정 불가" : item.score}</p>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full" style={{ width: `${item.score ?? 0}%`, background: scoreColor(item.score) }} />
            </div>
            <p className="mt-1 text-xs text-slate-400">{item.detail}{item.reason ? ` — ${item.reason}` : ""}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

function History({ session }: { session: Session }) {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const { ref, width } = useWidth(600);
  useEffect(() => {
    visionApi.sessions(session.participant).then((body) => setSessions(body.sessions)).catch(() => setSessions([]));
  }, [session.participant]);
  if (!sessions) return null;
  const scored = sessions.filter((item) => item.status === "completed" && item.summary && item.summary.score_kind === session.summary?.score_kind).reverse();
  const points = scored.filter((item) => item.summary!.score !== null);
  const height = 180;
  const x = (index: number) => 30 + (points.length > 1 ? (index / (points.length - 1)) * (width - 50) : (width - 50) / 2);
  const y = (value: number) => 12 + (1 - value / 100) * (height - 36);
  const components = Object.keys(session.summary?.score_components ?? {});
  return (
    <Card>
      <CardTitle
        title={session.participant ? `${session.participant}의 변화` : "전체 기록의 변화"}
        description={session.participant ? "같은 참여자 ID로 분석한 기록입니다." : "참여자 ID 없이 분석한 기록이 함께 표시됩니다. 개인별로 보려면 업로드할 때 참여자 ID를 입력하세요."}
      />
      {points.length < 2 ? (
        <p className="text-sm text-slate-400">비교할 점수 기록이 {points.length}개입니다. 같은 방식으로 2회 이상 분석하면 변화 그래프가 표시됩니다.</p>
      ) : (
        <div ref={ref} className="w-full min-w-0 overflow-hidden">
          <svg width={width} height={height} role="img" aria-label={`점수 변화 ${points.map((item) => item.summary!.score).join(", ")}`}>
            {[0, 50, 100].map((tick) => <g key={tick}><line x1={30} x2={width - 20} y1={y(tick)} y2={y(tick)} stroke="rgba(255,255,255,.07)" /><text x={24} y={y(tick) + 4} textAnchor="end" className="fill-slate-500 text-[10px]">{tick}</text></g>)}
            <path d={points.map((item, index) => `${index ? "L" : "M"}${x(index)} ${y(item.summary!.score!)}`).join("")} fill="none" stroke="#fbbf24" strokeWidth={2.5} />
            {points.map((item, index) => <circle key={item.id} cx={x(index)} cy={y(item.summary!.score!)} r={item.id === session.id ? 6 : 4} fill={item.id === session.id ? "#fff" : "#fbbf24"} />)}
          </svg>
        </div>
      )}
      {scored.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="text-slate-400"><tr className="border-b border-white/10"><th className="py-2 pr-3">분석 일시</th><th className="pr-3">종합</th>{components.map((key) => <th key={key} className="pr-3">{COMPONENT_LABELS[key]?.split(" (")[0] ?? key}</th>)}<th /></tr></thead>
            <tbody>
              {scored.map((item) => (
                <tr key={item.id} className={`border-b border-white/5 ${item.id === session.id ? "bg-white/5" : ""}`}>
                  <td className="py-2 pr-3 text-slate-300">{dateTime(item.created_at)}</td>
                  <td className="pr-3 font-bold text-white">{item.summary!.score ?? "–"}</td>
                  {components.map((key) => <td key={key} className="pr-3 text-slate-300">{item.summary!.score_components?.[key] ?? "–"}</td>)}
                  <td><Link href={`/pedal-score?id=${item.id}`} className="text-amber-300">보기</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function Content() {
  const view = useSessionView();
  return (
    <SessionStates view={view} target="pedal-score">
      {(analysis: Analysis, session) =>
        analysis.score ? (
          <>
            <div className="grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
              <ScoreCard score={analysis.score} />
              <Card>
                <CardTitle title="개선을 위한 피드백" description="측정값과 설정 기준을 비교해 만든 문장입니다." />
                {analysis.score.feedback.length ? (
                  <ul className="space-y-2 text-sm text-slate-200">{analysis.score.feedback.map((item) => <li key={item} className="rounded-xl bg-white/[.04] p-3">{item}</li>)}</ul>
                ) : (
                  <p className="text-sm text-slate-400">측정할 수 있는 항목이 부족해 피드백을 만들지 않았습니다.</p>
                )}
                <Link href={`/vision?id=${session.id}`} className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-white/15 px-3 text-xs font-bold text-white">영상에서 장면 확인</Link>
              </Card>
            </div>
            <Notice title="점수 해석 주의">{analysis.score.disclaimer} 기준값은 초기 실험값이며 실제 데이터로 재보정될 예정입니다.</Notice>
            <History session={session} />
          </>
        ) : (
          <Notice title="이 분석에는 점수가 없습니다." />
        )
      }
    </SessionStates>
  );
}

export function ScorePage() {
  const params = useSearchParams();
  return (
    <VisionShell active="score" sessionId={params.get("id")} title="PSI Score" description="영상에서 측정한 발 움직임만으로 계산한 페달 조작 점수입니다. 운전 안전 점수나 사고 위험도가 아닙니다.">
      <ServerGate>{() => <Content />}</ServerGate>
    </VisionShell>
  );
}
