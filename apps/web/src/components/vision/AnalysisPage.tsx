"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useWidth } from "@/components/useWidth";
import { DeleteButton, SessionStates, useSessionView } from "@/components/vision/VisionPage";
import { Card, CardTitle, Metric, Notice, ServerGate, VisionShell } from "@/components/vision/VisionShell";
import { visionApi } from "@/lib/vision/api";
import { clock, ms, percent, ZONE_COLORS } from "@/lib/vision/format";
import type { Analysis, Track } from "@/lib/vision/types";

function DurationBars({ analysis }: { analysis: Analysis }) {
  const { ref, width } = useWidth(600);
  const switches = analysis.transitions.filter((item) => item.kind === "switch");
  const valid = switches.filter((item) => item.valid);
  if (!switches.length) return <p className="text-sm text-slate-400">감지된 페달 전환이 없습니다.</p>;
  const maxUs = Math.max(...valid.map((item) => item.duration_us), 500_000);
  const height = 180;
  const bar = Math.min(42, (width - 40) / switches.length - 6);
  const y = (us: number) => height - 24 - (us / maxUs) * (height - 44);
  const median = analysis.summary.all.median_us;
  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      <svg width={width} height={height} role="img" aria-label={`개별 전환 시간 ${valid.map((item) => ms(item.duration_us)).join(", ")}`}>
        {[0.25, 0.5, 0.75, 1].map((fraction) => (
          <g key={fraction}>
            <line x1={34} x2={width} y1={y(maxUs * fraction)} y2={y(maxUs * fraction)} stroke="rgba(255,255,255,.07)" />
            <text x={30} y={y(maxUs * fraction) + 4} textAnchor="end" className="fill-slate-500 text-[10px]">{Math.round((maxUs * fraction) / 1000)}</text>
          </g>
        ))}
        {median !== null && <line x1={34} x2={width} y1={y(median)} y2={y(median)} stroke="#fbbf24" strokeDasharray="4 4" />}
        {switches.map((item, index) => {
          const x = 40 + index * (bar + 6);
          if (!item.valid) return <g key={item.id}><rect x={x} y={height - 60} width={bar} height={36} fill="rgba(245,158,11,.15)" stroke="#f59e0b" strokeDasharray="3 3" /><text x={x + bar / 2} y={height - 38} textAnchor="middle" className="fill-amber-300 text-[9px]">?</text></g>;
          return (
            <g key={item.id}>
              <rect x={x} y={y(item.duration_us)} width={bar} height={height - 24 - y(item.duration_us)} rx={3} fill={item.from === "accel" ? ZONE_COLORS.brake : ZONE_COLORS.accel} opacity={0.85} />
              <text x={x + bar / 2} y={height - 8} textAnchor="middle" className="fill-slate-400 text-[9px]">{item.id.replace("TR", "")}</text>
            </g>
          );
        })}
      </svg>
      <p className="mt-1 text-[11px] text-slate-500">ms · 빨강: 가속→브레이크 · 초록: 브레이크→가속 · 점선: 중앙값 · 물음표: 추적이 끊겨 판별 불가</p>
    </div>
  );
}

function PathPlot({ sessionId, analysis, track }: { sessionId: string; analysis: Analysis; track: Track }) {
  const { width: w, height: h } = analysis.video;
  const segments: string[] = [];
  let current = "";
  for (const frame of track.frames) {
    if (!frame.center) {
      if (current) segments.push(current);
      current = "";
      continue;
    }
    current += `${current ? "L" : "M"}${(frame.center[0] * w).toFixed(1)} ${(frame.center[1] * h).toFixed(1)}`;
  }
  if (current) segments.push(current);
  const rect = (box: number[], color: string) => <rect x={box[0] * w} y={box[1] * h} width={box[2] * w} height={box[3] * h} fill={`${color}22`} stroke={color} strokeWidth={Math.max(2, w / 320)} />;
  return (
    <div className="relative overflow-hidden rounded-xl bg-black" style={{ aspectRatio: `${w} / ${h}` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={visionApi.posterUrl(sessionId)} alt="" className="absolute inset-0 size-full opacity-45" />
      <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 size-full" role="img" aria-label="발 중심의 이동 경로">
        {rect(track.regions.brake, ZONE_COLORS.brake)}
        {rect(track.regions.accel, ZONE_COLORS.accel)}
        {segments.map((path, index) => <path key={index} d={path} fill="none" stroke="#fbbf24" strokeWidth={Math.max(2, w / 400)} strokeLinejoin="round" opacity={0.9} />)}
      </svg>
    </div>
  );
}

function PositionChart({ analysis, track }: { analysis: Analysis; track: Track }) {
  const { ref, width } = useWidth(600);
  const height = 170;
  const duration = analysis.video.duration_us;
  const x = (us: number) => 30 + (us / duration) * (width - 40);
  const y = (value: number) => 10 + value * (height - 30);
  const lines: Record<"x" | "y", string> = { x: "", y: "" };
  let gap = true;
  for (const frame of track.frames) {
    if (!frame.center) {
      gap = true;
      continue;
    }
    lines.x += `${gap ? "M" : "L"}${x(frame.t_us).toFixed(1)} ${y(frame.center[0]).toFixed(1)}`;
    lines.y += `${gap ? "M" : "L"}${x(frame.t_us).toFixed(1)} ${y(frame.center[1]).toFixed(1)}`;
    gap = false;
  }
  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      <svg width={width} height={height} role="img" aria-label="시간에 따른 발 중심의 가로(X)·세로(Y) 위치">
        {analysis.segments.map((segment) => <rect key={`${segment.start_us}`} x={x(segment.start_us)} y={10} width={Math.max(1, x(segment.end_us) - x(segment.start_us))} height={height - 30} fill={ZONE_COLORS[segment.zone]} opacity={segment.zone === "unknown" ? 0.25 : 0.1} />)}
        <path d={lines.x} fill="none" stroke="#fbbf24" strokeWidth={2} />
        <path d={lines.y} fill="none" stroke="#38bdf8" strokeWidth={1.5} opacity={0.8} />
        <text x={0} y={14} className="fill-slate-500 text-[10px]">0</text>
        <text x={0} y={height - 18} className="fill-slate-500 text-[10px]">1</text>
        <text x={width - 4} y={height - 4} textAnchor="end" className="fill-slate-500 text-[10px]">{clock(duration)}</text>
      </svg>
      <p className="text-[11px] text-slate-500"><span className="text-amber-300">노랑</span>: 가로 위치(X) · <span className="text-sky-300">파랑</span>: 세로 위치(Y) · 배경: 페달 영역 상태 · 끊긴 곳은 추적 실패</p>
    </div>
  );
}

function Content() {
  const view = useSessionView();
  const [showAll, setShowAll] = useState(false);
  return (
    <SessionStates view={view} target="foot-analysis">
      {(analysis, session) => {
        const { summary, tracking, motion, patterns } = analysis;
        const ab = summary.by_direction["accel->brake"];
        const ba = summary.by_direction["brake->accel"];
        const events = analysis.events.filter((event) => showAll || event.type !== "move_start" && event.type !== "move_end");
        return (
          <>
            <Notice tone="info" title="측정 기준">{analysis.measurement_basis} 거리는 실제 cm가 아니라 두 페달 중심 사이 거리를 1로 둔 상대 단위입니다.</Notice>
            {analysis.warnings.map((warning) => <Notice key={warning.code} title={warning.message} />)}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Metric label="페달 전환 횟수" value={`${summary.valid_switch_count}회`} note={summary.excluded_switch_count ? `판별 불가 ${summary.excluded_switch_count}회 제외` : `전체 ${summary.switch_count}회`} />
              <Metric label="평균 전환 시간" value={ms(summary.all.mean_us)} note={`중앙값 ${ms(summary.all.median_us)}`} tone="warn" />
              <Metric label="가속 → 브레이크" value={ms(ab.median_us)} note={`${ab.count}회 · 중앙값`} tone="brake" />
              <Metric label="브레이크 → 가속" value={ms(ba.median_us)} note={`${ba.count}회 · 중앙값`} tone="accel" />
              <Metric label="추적 성공률" value={percent(tracking.coverage, 1)} note={`평균 신뢰도 ${percent(tracking.mean_confidence)}`} tone={tracking.coverage < 0.8 ? "warn" : undefined} />
              <Metric label="반복 편차 (변동계수)" value={summary.all.cv !== null ? percent(summary.all.cv) : "–"} note={`표준편차 ${ms(summary.all.std_us)}`} />
              <Metric label="불필요한 방향 전환" value={`${motion.reversal_count}회`} note={`같은 페달 복귀 ${summary.return_count}회`} />
              <Metric label="급격한 위치 변화" value={`${patterns.sudden_changes.length}회`} note={`짧은 반복 이동 ${patterns.rapid_alternations.length}회`} />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card><CardTitle title="개별 전환 시간" description="같은 동작을 반복했을 때 시간 편차를 확인합니다." /><DurationBars analysis={analysis} /></Card>
              <Card><CardTitle title="이동 경로" description="첫 프레임 위에 발 중심의 전체 이동 경로를 겹쳤습니다." /><PathPlot sessionId={session.id} analysis={analysis} track={view.track!} /></Card>
            </div>
            <Card><CardTitle title="시간에 따른 발 위치" /><PositionChart analysis={analysis} track={view.track!} /></Card>

            <Card>
              <CardTitle title="전환별 상세" description="영상상 전환 시간은 발이 움직이기 시작한 순간부터 도착 페달에서 멈춘 순간까지, 영역 이탈→진입은 박스가 페달 영역을 벗어나고 들어온 시각 차이입니다." />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead className="text-slate-400"><tr className="border-b border-white/10"><th className="py-2 pr-3">#</th><th className="pr-3">방향</th><th className="pr-3">시작</th><th className="pr-3">영상상 전환 시간</th><th className="pr-3">영역 이탈→진입</th><th className="pr-3">경로 효율</th><th className="pr-3">방향 전환</th><th>상태</th></tr></thead>
                  <tbody>
                    {analysis.transitions.map((item) => (
                      <tr key={item.id} className="border-b border-white/5 text-slate-200">
                        <td className="py-2 pr-3 font-mono">{item.id}</td>
                        <td className="pr-3">{item.label}</td>
                        <td className="pr-3 font-mono">{clock(item.start_us)}</td>
                        <td className="pr-3 font-bold tabular-nums">{item.valid ? `${ms(item.duration_us)} ±${ms(item.uncertainty_us)}` : "판별 불가"}</td>
                        <td className="pr-3 tabular-nums">{item.valid ? ms(item.zone_gap_us) : "–"}</td>
                        <td className="pr-3">{item.path_efficiency !== null ? percent(item.path_efficiency) : "–"}</td>
                        <td className="pr-3">{item.reversals}회</td>
                        <td className={item.valid ? "text-green-300" : "text-amber-300"}>{item.status === "tracking_gap" ? "추적 끊김 · 통계 제외" : item.kind === "return" ? "같은 페달 복귀" : item.status === "ambiguous_path" ? "겹침 구간 포함" : item.timing_basis === "movement" ? "측정" : "영역 기준"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
              <Card>
                <CardTitle title="이벤트 기록" action={<label className="flex items-center gap-2 text-xs text-slate-400"><input type="checkbox" checked={showAll} onChange={(event) => setShowAll(event.target.checked)} />이동 시작·정지 포함</label>} />
                <ol className="timeline-scroll max-h-[360px] space-y-1 overflow-y-auto font-mono text-xs">
                  {events.map((event) => <li key={`${event.type}-${event.t_us}`} className="flex gap-3 text-slate-300"><span className="text-slate-500">{clock(event.t_us)}</span><span>{event.label}</span></li>)}
                </ol>
              </Card>
              <Card>
                <CardTitle title="추적 실패 구간" description="이 구간의 발 위치와 페달 상태는 채워 넣지 않고 판별 불가로 둡니다." />
                {tracking.lost_segments.length === 0 ? (
                  <p className="text-sm text-green-300">추적이 끊긴 구간이 없습니다.</p>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {tracking.lost_segments.map((segment) => <li key={segment.start_us} className="flex justify-between rounded-lg bg-amber-400/10 px-3 py-2 text-amber-100"><span className="font-mono">{clock(segment.start_us)} – {clock(segment.end_us)}</span><span>{ms(segment.duration_us)}</span></li>)}
                  </ul>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <a href={visionApi.fileUrl(session.id, "analysis")} download={`${session.id}-analysis.json`} className="inline-flex min-h-10 items-center rounded-lg border border-white/15 px-3 text-xs font-bold text-white">지표 JSON</a>
                  <a href={visionApi.fileUrl(session.id, "track")} download={`${session.id}-track.json`} className="inline-flex min-h-10 items-center rounded-lg border border-white/15 px-3 text-xs font-bold text-white">프레임별 위치 JSON</a>
                  <DeleteButton session={session} />
                </div>
              </Card>
            </div>
          </>
        );
      }}
    </SessionStates>
  );
}

export function AnalysisPage() {
  const params = useSearchParams();
  return (
    <VisionShell active="analysis" sessionId={params.get("id")} title="PSI Analysis" description="영상에서 계산한 페달 전환 횟수·시간, 이동 경로, 반복 편차, 추적 신뢰도를 확인합니다.">
      <ServerGate>{() => <Content />}</ServerGate>
    </VisionShell>
  );
}
