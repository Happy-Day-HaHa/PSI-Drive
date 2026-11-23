"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PauseIcon, PlayIcon } from "@/components/Icons";
import { useWidth } from "@/components/useWidth";
import { Card, CardTitle } from "@/components/vision/VisionShell";
import { visionApi } from "@/lib/vision/api";
import { clock, ms, percent, ZONE_COLORS, ZONE_LABELS } from "@/lib/vision/format";
import type { Analysis, Box, Track, TrackFrame } from "@/lib/vision/types";

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: (now: number, metadata: { mediaTime: number; presentedFrames: number }) => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

const TRAIL = 24;
const SPEEDS = [0.25, 0.5, 1, 2];

/** t_us 이하에서 가장 가까운 프레임. 분석 시작 전이면 -1. */
export function frameAt(frames: TrackFrame[], tUs: number, halfInterval: number): number {
  if (!frames.length || tUs < frames[0].t_us - halfInterval) return -1;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid].t_us <= tUs + halfInterval) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function drawBox(context: CanvasRenderingContext2D, box: Box, width: number, height: number, color: string, fill: string | null, lineWidth: number) {
  const [x, y, w, h] = box;
  if (fill) {
    context.fillStyle = fill;
    context.fillRect(x * width, y * height, w * width, h * height);
  }
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.strokeRect(x * width, y * height, w * width, h * height);
}

function label(context: CanvasRenderingContext2D, text: string, x: number, y: number, background: string, color = "#08111f") {
  context.font = "bold 12px Pretendard Variable, -apple-system, sans-serif";
  const width = context.measureText(text).width + 10;
  context.fillStyle = background;
  context.fillRect(x, y - 17, width, 17);
  context.fillStyle = color;
  context.fillText(text, x + 5, y - 4.5);
}

export function VisionPlayer({ sessionId, analysis, track, seekRequest }: { sessionId: string; analysis: Analysis; track: Track; seekRequest: { t: number; n: number } | null }) {
  const videoRef = useRef<VideoWithFrameCallback>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [current, setCurrent] = useState<{ mediaUs: number; position: number }>({ mediaUs: 0, position: -1 });
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [overlay, setOverlay] = useState(true);
  const [maxDrift, setMaxDrift] = useState(0);
  const half = Math.round(track.frame_interval_us / 2);
  const regions = track.regions;
  const { width: videoW, height: videoH } = analysis.video;

  const draw = useCallback(
    (mediaUs: number) => {
      const canvas = canvasRef.current;
      const position = frameAt(track.frames, mediaUs, half);
      setCurrent({ mediaUs, position });
      if (position >= 0) {
        const drift = Math.abs(track.frames[position].t_us - mediaUs);
        if (drift <= track.frame_interval_us * 2) setMaxDrift((value) => Math.max(value, drift));
      }
      if (!canvas) return;
      const ratio = window.devicePixelRatio || 1;
      const { clientWidth: width, clientHeight: height } = canvas;
      if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
      if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
      const context = canvas.getContext("2d")!;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      if (!overlay) return;
      const frame = position >= 0 ? track.frames[position] : null;
      const zone = frame?.zone;
      drawBox(context, regions.brake, width, height, ZONE_COLORS.brake, zone === "brake" ? "rgba(239,68,68,.28)" : "rgba(239,68,68,.08)", 2);
      drawBox(context, regions.accel, width, height, ZONE_COLORS.accel, zone === "accel" ? "rgba(34,197,94,.28)" : "rgba(34,197,94,.08)", 2);
      label(context, "BRAKE", regions.brake[0] * width, regions.brake[1] * height, ZONE_COLORS.brake, "#fff");
      label(context, "ACCEL", regions.accel[0] * width, regions.accel[1] * height, ZONE_COLORS.accel);
      if (!frame) {
        label(context, "분석 범위 밖 (시작 프레임 이전)", 10, height - 10, "rgba(15,23,42,.85)", "#e2e8f0");
        return;
      }
      // 이동 궤적: 추적이 끊긴 곳에서는 선을 잇지 않는다.
      context.lineWidth = 3;
      for (let k = Math.max(1, position - TRAIL); k <= position; k += 1) {
        const a = track.frames[k - 1].center;
        const b = track.frames[k].center;
        if (!a || !b) continue;
        context.strokeStyle = `rgba(251,191,36,${0.15 + (0.85 * (k - position + TRAIL)) / TRAIL})`;
        context.beginPath();
        context.moveTo(a[0] * width, a[1] * height);
        context.lineTo(b[0] * width, b[1] * height);
        context.stroke();
      }
      if (frame.box && frame.center) {
        drawBox(context, frame.box, width, height, "#fbbf24", null, 2.5);
        context.fillStyle = "#fbbf24";
        context.beginPath();
        context.arc(frame.center[0] * width, frame.center[1] * height, 5, 0, Math.PI * 2);
        context.fill();
        label(context, `FOOT ${Math.round(frame.confidence * 100)}%`, frame.box[0] * width, frame.box[1] * height, "#fbbf24");
      } else {
        context.fillStyle = "rgba(245,158,11,.16)";
        context.fillRect(0, 0, width, height);
        label(context, "추적 실패 · 판별 불가 (위치를 채워 넣지 않음)", 10, 28, "#f59e0b");
      }
    },
    [track, half, overlay, regions],
  );

  // 표시된 프레임의 mediaTime으로 오버레이를 그린다. currentTime만 믿지 않는다.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let handle = 0;
    let raf = 0;
    if (video.requestVideoFrameCallback) {
      const loop = (_: number, metadata: { mediaTime: number }) => {
        draw(Math.round(metadata.mediaTime * 1e6));
        handle = video.requestVideoFrameCallback!(loop);
      };
      handle = video.requestVideoFrameCallback(loop);
    } else {
      const loop = () => {
        draw(Math.round(video.currentTime * 1e6));
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    const redraw = () => draw(Math.round(video.currentTime * 1e6));
    window.addEventListener("resize", redraw);
    redraw();
    return () => {
      if (handle && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(handle);
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", redraw);
    };
  }, [draw]);

  const seekTo = useCallback((tUs: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    // 프레임 경계에 정확히 두면 이전 프레임이 보일 수 있어 1ms 뒤로 둔다.
    video.currentTime = Math.max(0, tUs / 1e6 + 0.001);
  }, []);

  useEffect(() => {
    if (seekRequest) seekTo(seekRequest.t);
  }, [seekRequest, seekTo]);

  const step = useCallback(
    (direction: 1 | -1) => {
      const position = current.position;
      const frames = track.frames;
      const target = position < 0 ? frames[0] : frames[Math.min(frames.length - 1, Math.max(0, position + direction))];
      seekTo(target.t_us);
    },
    [current.position, track.frames, seekTo],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement)?.closest("input,select,textarea")) return;
      if (event.key === "ArrowRight") step(1);
      else if (event.key === "ArrowLeft") step(-1);
      else if (event.key === " ") {
        event.preventDefault();
        const video = videoRef.current;
        if (video) void (video.paused ? video.play() : video.pause());
      } else return;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  const frame = current.position >= 0 ? track.frames[current.position] : null;

  return (
    <Card>
      <CardTitle
        title="분석 영상"
        description="재생 중 표시되는 프레임의 시각에 맞춰 발 박스·페달 영역·이동 궤적을 그립니다."
        action={
          <div className="flex gap-1 rounded-xl bg-black/30 p-1 text-xs font-bold">
            <button type="button" aria-pressed={!overlay} onClick={() => setOverlay(false)} className={`rounded-lg px-3 py-1.5 ${!overlay ? "bg-white text-[#0b1424]" : "text-slate-300"}`}>원본 영상</button>
            <button type="button" aria-pressed={overlay} onClick={() => setOverlay(true)} className={`rounded-lg px-3 py-1.5 ${overlay ? "bg-white text-[#0b1424]" : "text-slate-300"}`}>분석 화면</button>
          </div>
        }
      />
      <div className="relative mx-auto overflow-hidden rounded-xl bg-black" style={{ aspectRatio: `${videoW} / ${videoH}`, maxHeight: "64vh", maxWidth: `calc(64vh * ${videoW / videoH})` }}>
        <video
          ref={videoRef}
          src={visionApi.videoUrl(sessionId)}
          muted
          playsInline
          preload="auto"
          className="size-full"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onSeeked={(event) => draw(Math.round(event.currentTarget.currentTime * 1e6))}
          onClick={(event) => void (event.currentTarget.paused ? event.currentTarget.play() : event.currentTarget.pause())}
        />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 size-full" aria-hidden />
        <div className="pointer-events-none absolute right-2 bottom-2 rounded bg-black/70 px-2 py-1 font-mono text-[11px] text-white tabular-nums">
          {clock(current.mediaUs)} · #{frame?.index ?? "–"}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => step(-1)} className="min-h-10 rounded-lg border border-white/15 px-3 text-xs font-bold" aria-label="이전 프레임 (←)">◀ 프레임</button>
        <button
          type="button"
          onClick={() => {
            const video = videoRef.current;
            if (video) void (video.paused ? video.play() : video.pause());
          }}
          className="grid min-h-10 min-w-12 place-items-center rounded-lg bg-white text-[#0b1424]"
          aria-label={playing ? "일시정지 (Space)" : "재생 (Space)"}
        >
          {playing ? <PauseIcon className="size-4" /> : <PlayIcon className="size-4" />}
        </button>
        <button type="button" onClick={() => step(1)} className="min-h-10 rounded-lg border border-white/15 px-3 text-xs font-bold" aria-label="다음 프레임 (→)">프레임 ▶</button>
        <div className="ml-auto flex gap-1 rounded-lg bg-black/30 p-1 text-[11px] font-bold">
          {SPEEDS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={speed === value}
              onClick={() => {
                setSpeed(value);
                if (videoRef.current) videoRef.current.playbackRate = value;
              }}
              className={`rounded px-2 py-1 ${speed === value ? "bg-white text-[#0b1424]" : "text-slate-300"}`}
            >
              {value}x
            </button>
          ))}
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
        <div className="rounded-lg bg-white/[.04] p-2.5"><dt className="text-slate-400">발 위치 상태</dt><dd className="mt-0.5 font-bold" style={{ color: frame ? ZONE_COLORS[frame.zone] : undefined }}>{frame ? ZONE_LABELS[frame.zone] : "분석 범위 밖"}</dd></div>
        <div className="rounded-lg bg-white/[.04] p-2.5"><dt className="text-slate-400">추적 신뢰도</dt><dd className={`mt-0.5 font-bold ${frame?.status === "lost" ? "text-amber-300" : "text-white"}`}>{frame ? (frame.status === "lost" ? `실패 (${percent(frame.confidence)})` : percent(frame.confidence)) : "–"}</dd></div>
        <div className="rounded-lg bg-white/[.04] p-2.5"><dt className="text-slate-400">발 중심 (x, y)</dt><dd className="mt-0.5 font-mono font-bold text-white">{frame?.center ? `${frame.center[0].toFixed(3)}, ${frame.center[1].toFixed(3)}` : "–"}</dd></div>
        <div className="rounded-lg bg-white/[.04] p-2.5"><dt className="text-slate-400">이동 속도</dt><dd className="mt-0.5 font-bold text-white">{frame?.speed != null ? `${frame.speed.toFixed(2)} 페달간격/s` : "–"}</dd></div>
        <div className="rounded-lg bg-white/[.04] p-2.5"><dt className="text-slate-400">표시-오버레이 시각 차</dt><dd className={`mt-0.5 font-bold ${maxDrift > track.frame_interval_us ? "text-red-300" : "text-green-300"}`}>최대 {ms(maxDrift)} {maxDrift <= track.frame_interval_us ? "(1프레임 이내)" : "(1프레임 초과)"}</dd></div>
      </dl>
      <Timeline analysis={analysis} track={track} nowUs={current.mediaUs} onSeek={seekTo} />
    </Card>
  );
}

function Timeline({ analysis, track, nowUs, onSeek }: { analysis: Analysis; track: Track; nowUs: number; onSeek: (tUs: number) => void }) {
  const { ref, width } = useWidth(640);
  const duration = analysis.video.duration_us;
  const x = (tUs: number) => (Math.min(Math.max(tUs, 0), duration) / duration) * width;
  const marks = useMemo(() => analysis.events.filter((event) => /_(enter|exit)$/.test(event.type)), [analysis.events]);
  const start = track.frames[0]?.t_us ?? 0;
  return (
    <div className="mt-4">
      <div className="mb-1.5 flex flex-wrap gap-3 text-[11px] text-slate-400">
        {(["accel", "brake", "between", "ambiguous", "unknown"] as const).map((zone) => (
          <span key={zone} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: ZONE_COLORS[zone] }} />{ZONE_LABELS[zone]}</span>
        ))}
      </div>
      <div ref={ref} className="relative w-full min-w-0 overflow-hidden">
        <svg
          width={width}
          height={54}
          className="block cursor-pointer"
          role="slider"
          aria-label="분석 타임라인. 클릭하면 해당 시각으로 이동"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration / 1000)}
          aria-valuenow={Math.round(nowUs / 1000)}
          tabIndex={0}
          onClick={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            onSeek(((event.clientX - bounds.left) / bounds.width) * duration);
          }}
        >
          <rect x={0} y={14} width={width} height={22} rx={4} fill="rgba(255,255,255,.05)" />
          {start > 0 && <rect x={0} y={14} width={x(start)} height={22} fill="rgba(255,255,255,.03)" />}
          {analysis.segments.map((segment) => (
            <rect key={`${segment.start_us}-${segment.zone}`} x={x(segment.start_us)} y={14} width={Math.max(1, x(segment.end_us) - x(segment.start_us))} height={22} fill={ZONE_COLORS[segment.zone]} opacity={segment.zone === "unknown" ? 0.55 : 0.85} />
          ))}
          {analysis.transitions.filter((item) => item.kind === "switch").map((item) => (
            <g key={item.id}>
              <line x1={x(item.start_us)} x2={x(item.end_us)} y1={8} y2={8} stroke={item.valid ? "#fbbf24" : "#64748b"} strokeWidth={3} />
            </g>
          ))}
          {marks.map((event) => <line key={`${event.type}-${event.t_us}`} x1={x(event.t_us)} x2={x(event.t_us)} y1={38} y2={46} stroke="#cbd5e1" strokeWidth={1} />)}
          <line x1={x(nowUs)} x2={x(nowUs)} y1={2} y2={52} stroke="#fff" strokeWidth={2} />
        </svg>
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500"><span>00:00.00</span><span>노란 선: 측정된 페달 전환 구간</span><span>{clock(duration)}</span></div>
    </div>
  );
}
