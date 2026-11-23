"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Card, CardTitle } from "@/components/vision/VisionShell";
import { visionApi } from "@/lib/vision/api";
import { clock, ZONE_COLORS } from "@/lib/vision/format";
import type { Box, Calibration, Session } from "@/lib/vision/types";

type Tool = "brake" | "accel" | "foot";

const TOOLS: { key: Tool; label: string; color: string; guide: string }[] = [
  { key: "brake", label: "브레이크페달", color: ZONE_COLORS.brake, guide: "브레이크 발판(발이 닿는 넓은 면)만 감싸세요." },
  { key: "accel", label: "가속페달", color: ZONE_COLORS.accel, guide: "가속페달 발판만 감싸세요." },
  { key: "foot", label: "발 (신발)", color: "#fbbf24", guide: "신발 전체에 딱 맞게 감싸세요. 바닥이 많이 들어가면 추적이 흔들립니다." },
];

const MIN_SIZE = 0.015;

export function RegionCalibrator({ session, busy, onSubmit }: { session: Session; busy: boolean; onSubmit: (calibration: Calibration) => void }) {
  const video = session.video_info!;
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>("brake");
  const [boxes, setBoxes] = useState<Partial<Record<Tool, Box>>>(() => {
    const previous = session.calibration;
    return previous ? { brake: previous.brake, accel: previous.accel, foot: previous.foot } : {};
  });
  const [draft, setDraft] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [time, setTime] = useState(session.calibration?.start_time_us ? session.calibration.start_time_us / 1e6 : 0);
  const [duration, setDuration] = useState(video.duration_us / 1e6);
  const frameStep = 1 / Math.max(video.fps, 1);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const onLoaded = () => {
      if (Number.isFinite(element.duration)) setDuration(element.duration);
      element.currentTime = time;
    };
    element.addEventListener("loadedmetadata", onLoaded, { once: true });
    return () => element.removeEventListener("loadedmetadata", onLoaded);
    // 처음 한 번만 이전에 고른 시작 위치로 이동한다.
  }, []);

  const seek = (value: number) => {
    const next = Math.min(Math.max(0, value), Math.max(0, duration - frameStep / 2));
    setTime(next);
    if (videoRef.current) videoRef.current.currentTime = next;
  };

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = stageRef.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)), y: Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)) };
  };

  const finish = () => {
    if (!draft) return;
    const box: Box = [Math.min(draft.x0, draft.x1), Math.min(draft.y0, draft.y1), Math.abs(draft.x1 - draft.x0), Math.abs(draft.y1 - draft.y0)];
    setDraft(null);
    if (box[2] < MIN_SIZE || box[3] < MIN_SIZE) return;
    const next = { ...boxes, [tool]: box };
    setBoxes(next);
    const missing = TOOLS.find((item) => !next[item.key]);
    if (missing) setTool(missing.key);
  };

  const complete = TOOLS.every((item) => boxes[item.key]);
  const active = TOOLS.find((item) => item.key === tool)!;

  return (
    <Card>
      <CardTitle
        title="페달 영역과 발 지정"
        description="일반 사전학습 AI 모델은 자동차 페달과 신발을 구분하도록 학습되지 않았기 때문에, 첫 분석에서는 세 영역을 직접 지정합니다. 지정한 발은 이후 프레임에서 자동으로 추적합니다."
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <div>
          <div
            ref={stageRef}
            className="relative mx-auto w-full touch-none overflow-hidden rounded-xl bg-black select-none"
            style={{ aspectRatio: `${video.width} / ${video.height}`, maxHeight: "62vh", maxWidth: `calc(62vh * ${video.width / video.height})` }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              const p = point(event);
              setDraft({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
            }}
            onPointerMove={(event) => {
              if (!draft) return;
              const p = point(event);
              setDraft({ ...draft, x1: p.x, y1: p.y });
            }}
            onPointerUp={finish}
            onPointerCancel={() => setDraft(null)}
            role="application"
            aria-label={`${active.label} 영역을 드래그해서 지정`}
          >
            <video ref={videoRef} src={visionApi.videoUrl(session.id)} muted playsInline preload="auto" className="pointer-events-none size-full" onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)} />
            {TOOLS.map((item) => {
              const box = boxes[item.key];
              if (!box) return null;
              return (
                <div key={item.key} className="pointer-events-none absolute border-2" style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%`, borderColor: item.color, background: `${item.color}22` }}>
                  <span className="absolute -top-5 left-[-2px] px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap text-black" style={{ background: item.color }}>{item.label}</span>
                </div>
              );
            })}
            {draft && <div className="pointer-events-none absolute border-2 border-dashed" style={{ left: `${Math.min(draft.x0, draft.x1) * 100}%`, top: `${Math.min(draft.y0, draft.y1) * 100}%`, width: `${Math.abs(draft.x1 - draft.x0) * 100}%`, height: `${Math.abs(draft.y1 - draft.y0) * 100}%`, borderColor: active.color }} />}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={() => seek(time - frameStep)} className="min-h-10 rounded-lg border border-white/15 px-3 text-xs font-bold" aria-label="이전 프레임">◀ 1프레임</button>
            <input type="range" min={0} max={duration} step={frameStep} value={time} onChange={(event) => seek(Number(event.target.value))} className="playhead-range min-w-0 flex-1 bg-white/15" aria-label="분석 시작 프레임 선택" />
            <button type="button" onClick={() => seek(time + frameStep)} className="min-h-10 rounded-lg border border-white/15 px-3 text-xs font-bold" aria-label="다음 프레임">1프레임 ▶</button>
            <span className="w-[72px] text-right font-mono text-xs text-slate-300 tabular-nums">{clock(time * 1e6)}</span>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">이 프레임부터 분석합니다. 발이 페달 위에 있고 신발 전체가 잘 보이는 프레임을 고르세요.</p>
        </div>
        <div className="space-y-2">
          {TOOLS.map((item, index) => (
            <button key={item.key} type="button" onClick={() => setTool(item.key)} aria-pressed={tool === item.key} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${tool === item.key ? "border-white/40 bg-white/10" : "border-white/10 hover:bg-white/5"}`}>
              <span className="grid size-7 shrink-0 place-items-center rounded-lg text-xs font-black text-black" style={{ background: item.color }}>{index + 1}</span>
              <span className="min-w-0 flex-1">
                <b className="block text-sm text-white">{item.label}</b>
                <span className="block text-[11px] leading-snug text-slate-400">{item.guide}</span>
              </span>
              <span className={`text-[11px] font-bold ${boxes[item.key] ? "text-green-300" : "text-slate-500"}`}>{boxes[item.key] ? "지정됨" : "미지정"}</span>
            </button>
          ))}
          <button type="button" onClick={() => { setBoxes({}); setTool("brake"); }} className="min-h-10 w-full rounded-xl border border-white/10 text-xs font-bold text-slate-300">모두 지우기</button>
          <button
            type="button"
            disabled={!complete || busy}
            onClick={() => onSubmit({ start_frame: 0, start_time_us: Math.round(time * 1e6), brake: boxes.brake!, accel: boxes.accel!, foot: boxes.foot! })}
            className="min-h-12 w-full rounded-xl bg-amber-400 text-sm font-extrabold text-[#1c1300] disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-slate-500"
          >
            {busy ? "분석 요청 중…" : complete ? "이 설정으로 분석 시작" : "세 영역을 모두 지정하세요"}
          </button>
        </div>
      </div>
    </Card>
  );
}
