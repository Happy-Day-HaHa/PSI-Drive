"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ApiError, apiBase, defaultApiBase, saveApiBase, visionApi } from "@/lib/vision/api";
import { dateTime, ms, STAGE_LABELS } from "@/lib/vision/format";
import type { Analysis, Session, Track, VisionStatus } from "@/lib/vision/types";

const TABS = [
  { key: "camera", label: "PSI Camera", sub: "촬영·업로드", href: "/camera" },
  { key: "vision", label: "PSI Vision", sub: "추적 영상", href: "/vision" },
  { key: "analysis", label: "PSI Analysis", sub: "움직임 지표", href: "/foot-analysis" },
  { key: "score", label: "PSI Score", sub: "조작 점수", href: "/pedal-score" },
] as const;

export type VisionTab = (typeof TABS)[number]["key"];

export function VisionShell({ active, sessionId, title, description, children, action }: { active: VisionTab; sessionId?: string | null; title: string; description: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="text-slate-100">
      <div className="mx-auto max-w-[1280px] space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-[.16em] text-amber-300 uppercase">PSI Drive · Pedal video AI</p>
            <h1 className="mt-1.5 text-[25px] font-bold tracking-[-.025em] text-white sm:text-[28px]">{title}</h1>
            <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-slate-400 sm:text-sm">{description}</p>
          </div>
          {action}
        </header>
        <nav aria-label="페달 영상 분석 단계" className="grid grid-cols-4 gap-1 rounded-2xl border border-white/10 bg-white/[.03] p-1">
          {TABS.map((tab) => {
            const href = tab.key !== "camera" && sessionId ? `${tab.href}?id=${sessionId}` : tab.href;
            const current = tab.key === active;
            return (
              <Link key={tab.key} href={href} aria-current={current ? "page" : undefined} className={`rounded-xl px-2 py-2.5 text-center transition ${current ? "bg-white text-[#0b1424]" : "text-slate-300 hover:bg-white/5"}`}>
                <b className="block text-[11px] sm:text-sm">{tab.label}</b>
                <span className="hidden text-[10px] text-slate-500 sm:block">{tab.sub}</span>
              </Link>
            );
          })}
        </nav>
        {children}
        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          영상에서 관측한 발 위치로 추정한 결과이며 실제 페달 입력(압력)을 측정한 값이 아닙니다. 운전 안전성이나 사고 위험을 판정하지 않습니다.
        </p>
      </div>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`min-w-0 rounded-2xl border border-white/10 bg-[#101c30] p-4 sm:p-5 ${className}`}>{children}</section>;
}

export function CardTitle({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-sm font-bold text-white sm:text-base">{title}</h2>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Metric({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "accel" | "brake" | "warn" }) {
  const color = tone === "accel" ? "text-green-400" : tone === "brake" ? "text-red-400" : tone === "warn" ? "text-amber-300" : "text-white";
  return (
    <div className="rounded-xl border border-white/10 bg-white/[.03] p-3.5">
      <p className="text-[11px] text-slate-400">{label}</p>
      <p className={`mt-1 text-xl font-bold tabular-nums ${color}`}>{value}</p>
      {note && <p className="mt-0.5 text-[11px] text-slate-500">{note}</p>}
    </div>
  );
}

export function Notice({ tone = "warn", title, children }: { tone?: "warn" | "error" | "info"; title: string; children?: ReactNode }) {
  const style = tone === "error" ? "border-red-400/30 bg-red-500/10 text-red-100" : tone === "info" ? "border-sky-400/25 bg-sky-500/10 text-sky-100" : "border-amber-400/30 bg-amber-400/10 text-amber-100";
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${style}`}>
      <p className="font-bold">{title}</p>
      {children && <div className="mt-1 text-xs leading-relaxed opacity-90">{children}</div>}
    </div>
  );
}

export function errorText(error: unknown): { title: string; hint: string | null; code: string } {
  if (error instanceof ApiError) return { title: error.message, hint: error.hint, code: error.code };
  return { title: "알 수 없는 오류가 발생했습니다.", hint: null, code: "unknown" };
}

/** 분석 서버 연결 상태. 연결이 안 되면 원인과 해결 방법을 보여 준다. */
export function useServerStatus() {
  const [status, setStatus] = useState<VisionStatus | null>(null);
  const [state, setState] = useState<"checking" | "online" | "offline">("checking");
  const check = useCallback(async () => {
    setState("checking");
    try {
      setStatus(await visionApi.status());
      setState("online");
    } catch {
      setState("offline");
    }
  }, []);
  useEffect(() => {
    void check(); // 마운트 시 한 번 서버 상태를 확인한다.
  }, [check]);
  return { status, state, check };
}

export function ServerOffline({ onRetry }: { onRetry: () => void }) {
  const [url, setUrl] = useState(() => (typeof window === "undefined" ? defaultApiBase() : apiBase()));
  return (
    <Card className="border-amber-400/30">
      <p className="text-[11px] font-bold tracking-[.12em] text-amber-300 uppercase">Analysis server offline</p>
      <h2 className="mt-1 text-lg font-bold text-white">분석 서버에 연결할 수 없습니다</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">
        영상 분석(OpenCV 발 추적)은 이 웹사이트가 아니라 별도의 Python 분석 서버에서 실행됩니다. 정적 웹 호스팅(Cloudflare Pages)만으로는 분석할 수 없으므로, 분석 서버를 실행하거나 실행 중인 서버 주소를 입력해 주세요.
      </p>
      <ol className="mt-4 space-y-1.5 rounded-xl bg-black/30 p-4 font-mono text-[12px] leading-relaxed text-slate-300">
        <li># 저장소 루트에서</li>
        <li>.venv/bin/uvicorn psi_api.main:app --port 8000</li>
      </ol>
      <form
        className="mt-4 flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          saveApiBase(url === defaultApiBase() ? null : url);
          onRetry();
        }}
      >
        <label className="sr-only" htmlFor="api-url">분석 서버 주소</label>
        <input id="api-url" value={url} onChange={(event) => setUrl(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-black/30 px-3 text-sm text-white" placeholder="http://localhost:8000" />
        <button type="submit" className="min-h-11 rounded-xl bg-amber-400 px-4 text-sm font-bold text-[#1c1300]">다시 연결</button>
      </form>
    </Card>
  );
}

export function ServerGate({ children }: { children: (status: VisionStatus) => ReactNode }) {
  const { status, state, check } = useServerStatus();
  if (state === "checking") return <Loading label="분석 서버 연결을 확인하고 있어요" />;
  if (state === "offline" || !status) return <ServerOffline onRetry={check} />;
  return <>{children(status)}</>;
}

export function Loading({ label }: { label: string }) {
  return (
    <Card>
      <div className="flex items-center gap-3 py-6" role="status" aria-live="polite">
        <span className="size-3 animate-pulse rounded-full bg-amber-300 motion-reduce:animate-none" />
        <p className="text-sm text-slate-300">{label}</p>
      </div>
    </Card>
  );
}

const ACTIVE = new Set(["uploading", "preparing", "queued", "analyzing"]);

/** 세션 상태를 처리 중일 때만 1초마다 다시 읽는다. */
export function useSession(id: string | null) {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let timer: number | undefined;
    const load = async () => {
      try {
        const next = await visionApi.session(id);
        if (cancelled) return;
        setSession(next);
        setError(null);
        if (ACTIVE.has(next.status)) timer = window.setTimeout(load, 1000);
      } catch (caught) {
        if (!cancelled) setError(caught);
      }
    };
    void load();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [id, tick]);
  return { session, error, reload: () => setTick((value) => value + 1) };
}

export function useResults(session: Session | null) {
  const [results, setResults] = useState<{ id: string; updated: string; analysis: Analysis; track: Track } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const ready = session?.status === "completed";
  const id = session?.id;
  const updated = session?.updated_at;
  useEffect(() => {
    if (!ready || !id || !updated) return;
    let cancelled = false;
    Promise.all([visionApi.analysis(id), visionApi.track(id)])
      .then(([analysis, track]) => {
        if (!cancelled) setResults({ id, updated, analysis, track });
      })
      .catch((caught) => {
        if (!cancelled) setError(caught);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, id, updated]);
  const current = results && results.id === id && results.updated === updated ? results : null;
  return { analysis: current?.analysis ?? null, track: current?.track ?? null, error };
}

export function ProgressCard({ session }: { session: Pick<Session, "status" | "stage" | "progress"> }) {
  const pct = Math.round((session.progress ?? 0) * 100);
  const preparing = session.status === "preparing" || session.status === "uploading";
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[.12em] text-amber-300 uppercase">{preparing ? "Preparing" : "Analyzing"}</p>
          <h2 className="mt-1 text-lg font-bold text-white">{preparing ? "영상을 확인하고 분석용으로 변환하고 있어요" : "발을 추적하고 페달 전환을 계산하고 있어요"}</h2>
          <p className="mt-1 text-xs text-slate-400">현재 단계: {STAGE_LABELS[session.stage] ?? session.stage}</p>
        </div>
        <p className="text-3xl font-black text-amber-300 tabular-nums">{pct}%</p>
      </div>
      <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-amber-300 transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </Card>
  );
}

export function FailureCard({ session, onRetry }: { session: Session; onRetry: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Card className="border-red-400/30">
      <p className="text-[11px] font-bold tracking-[.12em] text-red-300 uppercase">Analysis failed · {STAGE_LABELS[session.stage] ?? session.stage}</p>
      <h2 className="mt-1 text-lg font-bold text-white">{session.error?.message ?? "분석하지 못했습니다."}</h2>
      {session.error?.hint && <p className="mt-2 text-sm text-slate-300">{session.error.hint}</p>}
      <p className="mt-1 text-[11px] text-slate-500">오류 코드: {session.error?.code}</p>
      {problem && <p className="mt-2 text-sm text-red-300">{problem}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {session.video_info && <Link href={`/camera?id=${session.id}`} className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 text-sm font-bold text-[#0b1424]">영역 다시 지정</Link>}
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await visionApi.retry(session.id);
              onRetry();
            } catch (caught) {
              setProblem(errorText(caught).title);
            } finally {
              setBusy(false);
            }
          }}
          className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-bold text-white disabled:opacity-50"
        >
          실패한 단계부터 다시 시도
        </button>
      </div>
    </Card>
  );
}

const STATUS_BADGE: Record<string, string> = {
  completed: "bg-green-500/15 text-green-300",
  failed: "bg-red-500/15 text-red-300",
  ready: "bg-sky-500/15 text-sky-300",
};
const STATUS_TEXT: Record<string, string> = { completed: "분석 완료", failed: "실패", ready: "영역 지정 필요", preparing: "준비 중", queued: "대기", analyzing: "분석 중", uploading: "업로드 중" };

export function SessionList({ target, emptyAction = true }: { target: "vision" | "foot-analysis" | "pedal-score"; emptyAction?: boolean }) {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  useEffect(() => {
    visionApi.sessions().then((body) => setSessions(body.sessions)).catch(setProblem);
  }, []);
  if (problem) return <Notice tone="error" title={errorText(problem).title}>{errorText(problem).hint}</Notice>;
  if (!sessions) return <Loading label="분석 기록을 불러오고 있어요" />;
  if (!sessions.length)
    return (
      <Card>
        <div className="py-8 text-center">
          <p className="text-base font-bold text-white">분석 기록 없음</p>
          <p className="mt-1 text-sm text-slate-400">페달 영상을 업로드하면 여기에서 결과를 확인할 수 있습니다.</p>
          {emptyAction && <Link href="/camera" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-amber-400 px-5 text-sm font-bold text-[#1c1300]">페달 영상 업로드</Link>}
        </div>
      </Card>
    );
  return (
    <Card>
      <CardTitle title="분석 기록" description="확인할 영상을 선택하세요. 기록은 서버 보관 기간이 지나면 자동 삭제됩니다." />
      <ul className="divide-y divide-white/10">
        {sessions.map((session) => {
          const href = session.status === "ready" ? `/camera?id=${session.id}` : `/${target}?id=${session.id}`;
          return (
            <li key={session.id}>
              <Link href={href} className="flex flex-wrap items-center gap-3 py-3 hover:bg-white/[.02]">
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_BADGE[session.status] ?? "bg-amber-400/15 text-amber-200"}`}>{STATUS_TEXT[session.status] ?? session.status}</span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm text-white">{session.original_filename}</b>
                  <span className="text-[11px] text-slate-400">
                    {dateTime(session.created_at)} · {session.mode === "experiment" ? "실험 모드" : "주행 영상"}
                    {session.participant ? ` · ${session.participant}` : ""}
                  </span>
                </span>
                {session.summary && (
                  <span className="text-right text-xs text-slate-300 tabular-nums">
                    전환 {session.summary.valid_switch_count}회 · 중앙값 {ms(session.summary.median_transition_us)}
                    <b className="ml-2 text-amber-300">{session.summary.score !== null ? `${session.summary.score}점` : "점수 없음"}</b>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
