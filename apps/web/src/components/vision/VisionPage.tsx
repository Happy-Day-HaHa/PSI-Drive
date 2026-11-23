"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { VisionPlayer } from "@/components/vision/VisionPlayer";
import { Card, CardTitle, FailureCard, Loading, Notice, ProgressCard, ServerGate, SessionList, VisionShell, errorText, useResults, useSession } from "@/components/vision/VisionShell";
import { visionApi } from "@/lib/vision/api";
import { clock, ms, percent } from "@/lib/vision/format";
import type { Analysis, Session } from "@/lib/vision/types";

const PEDAL_EVENT = /^(accel|brake)_(enter|exit)$|^between_start$|^move_(start|end)$/;

export function DeleteButton({ session }: { session: Session }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        if (!window.confirm("이 영상과 분석 결과를 서버에서 완전히 삭제할까요? 되돌릴 수 없습니다.")) return;
        setBusy(true);
        try {
          await visionApi.remove(session.id);
          router.replace("/vision");
        } catch (caught) {
          window.alert(errorText(caught).title);
          setBusy(false);
        }
      }}
      className="min-h-10 rounded-xl border border-red-400/30 px-3 text-xs font-bold text-red-300 hover:bg-red-500/10 disabled:opacity-50"
    >
      영상·결과 삭제
    </button>
  );
}

export function useSessionView() {
  const params = useSearchParams();
  const id = params.get("id");
  const { session, error, reload } = useSession(id);
  const { analysis, track, error: resultsError } = useResults(session);
  return { id, session, error, reload, analysis, track, resultsError };
}

/** 세션 상태에 따라 진행률·실패·영역 지정 안내를 보여 주고, 완료되면 children을 그린다. */
export function SessionStates({ view, target, children }: { view: ReturnType<typeof useSessionView>; target: "vision" | "foot-analysis" | "pedal-score"; children: (analysis: Analysis, session: Session) => ReactNode }) {
  const { id, session, error, reload, analysis } = view;
  if (!id) return <SessionList target={target} />;
  if (error) {
    const info = errorText(error);
    return (
      <>
        <Notice tone="error" title={info.title}>{info.hint}</Notice>
        <SessionList target={target} />
      </>
    );
  }
  if (!session) return <Loading label="분석 기록을 불러오고 있어요" />;
  if (session.status === "failed") return <FailureCard session={session} onRetry={reload} />;
  if (session.status === "ready")
    return (
      <Card>
        <p className="text-sm font-bold text-white">아직 페달 영역과 발을 지정하지 않았습니다.</p>
        <Link href={`/camera?id=${session.id}`} className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-amber-400 px-4 text-sm font-bold text-[#1c1300]">영역 지정하러 가기</Link>
      </Card>
    );
  if (session.status !== "completed") return <ProgressCard session={session} />;
  if (view.resultsError) return <Notice tone="error" title={errorText(view.resultsError).title}>{errorText(view.resultsError).hint}</Notice>;
  if (!analysis) return <Loading label="분석 결과를 불러오고 있어요" />;
  return <>{children(analysis, session)}</>;
}

function Content() {
  const view = useSessionView();
  const [seek, setSeek] = useState<{ t: number; n: number } | null>(null);
  const [filter, setFilter] = useState<"pedal" | "all">("pedal");
  const go = (t: number) => setSeek((current) => ({ t, n: (current?.n ?? 0) + 1 }));
  return (
    <SessionStates view={view} target="vision">
      {(analysis, session) => {
        const events = analysis.events.filter((event) => filter === "all" || PEDAL_EVENT.test(event.type));
        const switches = analysis.transitions.filter((item) => item.kind === "switch");
        return (
          <>
            {analysis.warnings.map((warning) => <Notice key={warning.code} title={warning.message} />)}
            <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
              <VisionPlayer sessionId={session.id} analysis={analysis} track={view.track!} seekRequest={seek} />
              <Card className="xl:max-h-[calc(64vh+260px)] xl:overflow-hidden">
                <CardTitle
                  title="이벤트 기록"
                  description="클릭하면 해당 프레임으로 이동합니다."
                  action={
                    <select value={filter} onChange={(event) => setFilter(event.target.value as "pedal" | "all")} className="rounded-lg border border-white/15 bg-[#0b1424] px-2 py-1 text-xs text-white" aria-label="이벤트 종류">
                      <option value="pedal">페달·이동</option>
                      <option value="all">전체 (추적 포함)</option>
                    </select>
                  }
                />
                <ol className="timeline-scroll max-h-[420px] space-y-1 overflow-y-auto pr-1 xl:max-h-[calc(64vh+160px)]">
                  {events.map((event) => (
                    <li key={`${event.type}-${event.t_us}-${event.frame_index}`}>
                      <button type="button" onClick={() => go(event.t_us)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-white/5">
                        <span className="font-mono text-xs text-slate-400 tabular-nums">{clock(event.t_us)}</span>
                        <span className={`text-xs font-bold ${event.type.startsWith("accel") ? "text-green-300" : event.type.startsWith("brake") ? "text-red-300" : event.type.startsWith("tracking") || event.type === "ambiguous_start" ? "text-amber-300" : "text-slate-200"}`}>{event.label}</span>
                        <span className="ml-auto text-[10px] text-slate-500">±{ms(event.uncertainty_us)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
            <Card>
              <CardTitle title="페달 전환 구간" description="영상상 전환 시간 = 출발 페달에서 발이 움직이기 시작한 순간부터 도착 페달에서 멈춘 순간까지." action={<DeleteButton session={session} />} />
              {switches.length === 0 ? (
                <p className="text-sm text-slate-400">감지된 페달 전환이 없습니다.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {switches.map((item) => (
                    <button key={item.id} type="button" onClick={() => go(item.start_us)} className={`rounded-xl border px-3 py-2 text-left ${item.valid ? "border-white/10 hover:bg-white/5" : "border-amber-400/30 bg-amber-400/5"}`}>
                      <span className="block font-mono text-[10px] text-slate-400">{clock(item.start_us)}</span>
                      <b className={`text-sm ${item.from === "accel" ? "text-red-300" : "text-green-300"}`}>{item.label}</b>
                      <span className="ml-2 text-sm font-bold text-white tabular-nums">{item.valid ? ms(item.duration_us) : "판별 불가"}</span>
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-3 text-[11px] text-slate-500">
                추적 성공률 {percent(analysis.tracking.coverage, 1)} · 분석 {analysis.video.analyzed_frames}프레임 ({analysis.video.fps}fps, 시간 분해능 ±{ms(analysis.video.frame_interval_us / 2)}) · 추적기 {analysis.engine.tracker} · 설정 {analysis.config_version}
              </p>
            </Card>
          </>
        );
      }}
    </SessionStates>
  );
}

export function VisionPage() {
  const params = useSearchParams();
  return (
    <VisionShell active="vision" sessionId={params.get("id")} title="PSI Vision" description="원본 영상 위에 추적한 발 위치·페달 영역·이동 경로를 프레임 단위로 겹쳐 보여 줍니다.">
      <ServerGate>{() => <Content />}</ServerGate>
    </VisionShell>
  );
}
