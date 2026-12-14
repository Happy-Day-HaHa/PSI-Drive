"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PauseIcon, PlayIcon } from "@/components/Icons";
import { TimeChart } from "@/components/TimeChart";
import { Panel, PanelHeader } from "@/components/ui";
import {
  SESSION_VIDEO_URLS,
  type AnalyzedFinevuSession,
  type DriveSegment,
} from "@/lib/finevu-session";

type ChannelKey = "front" | "rear" | "pedal";

const CHANNELS: { key: ChannelKey; label: string; url: string }[] = [
  { key: "front", label: "전방", url: SESSION_VIDEO_URLS.front },
  { key: "rear", label: "후방", url: SESSION_VIDEO_URLS.rear },
  { key: "pedal", label: "페달", url: SESSION_VIDEO_URLS.pedal },
];

const RATES = [0.5, 1, 1.5] as const;

function interpolate(values: number[], dtMs: number, ms: number) {
  if (values.length === 0) return 0;
  const pos = Math.max(0, ms) / dtMs;
  const i0 = Math.min(Math.floor(pos), values.length - 1);
  const i1 = Math.min(i0 + 1, values.length - 1);
  const t = pos - i0;
  return values[i0] + (values[i1] - values[i0]) * t;
}

function formatClock(ms: number) {
  const clamped = Math.max(0, ms);
  const sec = Math.floor(clamped / 1000);
  const centi = Math.floor((clamped % 1000) / 10);
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  return `${String(mins).padStart(2, "0")}:${String(remSec).padStart(2, "0")}.${String(centi).padStart(2, "0")}`;
}

function segmentTone(kind: DriveSegment["kind"]) {
  if (kind === "caution") return "border-[#f2d6a7] bg-[#fffaf0] text-caution";
  if (kind === "brake") return "border-[#f5d0d5] bg-[#fff5f6] text-alert";
  if (kind === "transition") return "border-[#bfd4f6] bg-[#f4f8fe] text-brand";
  return "border-[#bfe6d5] bg-[#effaf5] text-good";
}

export function ThreeChannelDriveView({ session }: { session: AnalyzedFinevuSession }) {
  const { drive, log, bands } = session;
  const durationMs = log.durationMs;

  const [playheadMs, setPlayheadMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState<number>(1);
  const [expandedChannel, setExpandedChannel] = useState<ChannelKey | null>(null);
  const [highlightKey, setHighlightKey] = useState<string | null>(null);

  const videoRefs = useRef<Record<ChannelKey, HTMLVideoElement | null>>({
    front: null,
    rear: null,
    pedal: null,
  });

  const getAllVideos = () =>
    (["front", "rear", "pedal"] as const)
      .map((k) => videoRefs.current[k])
      .filter((v): v is HTMLVideoElement => v !== null);

  const seekAllVideos = useCallback(
    (ms: number) => {
      const clampedMs = Math.max(0, Math.min(durationMs, ms));
      const sec = clampedMs / 1000;
      for (const video of getAllVideos()) {
        if (Math.abs(video.currentTime - sec) > 0.015) {
          video.currentTime = sec;
        }
      }
      setPlayheadMs(clampedMs);
    },
    [durationMs],
  );

  useEffect(() => {
    for (const video of getAllVideos()) {
      video.playbackRate = rate;
    }
  }, [rate]);

  useEffect(() => {
    const videos = getAllVideos();
    if (!playing) {
      for (const video of videos) {
        if (!video.paused) video.pause();
      }
      return;
    }

    const front = videoRefs.current.front;
    if (front && front.currentTime >= durationMs / 1000 - 0.04) {
      seekAllVideos(0);
    }

    for (const video of videos) {
      video.playbackRate = rate;
      if (video.paused) {
        void video.play().catch(() => {});
      }
    }

    let rafId = 0;
    const syncTick = () => {
      const master = videoRefs.current.front;
      if (!master) return;

      const masterSec = master.currentTime;
      const masterMs = Math.min(durationMs, masterSec * 1000);
      setPlayheadMs(masterMs);

      for (const key of ["rear", "pedal"] as const) {
        const follower = videoRefs.current[key];
        if (!follower) continue;
        if (Math.abs(follower.currentTime - masterSec) > 0.045) {
          follower.currentTime = masterSec;
        }
        if (follower.paused && !master.paused && !master.ended) {
          void follower.play().catch(() => {});
        }
      }

      if (master.ended || masterMs >= durationMs - 20) {
        setPlaying(false);
        for (const video of getAllVideos()) {
          video.pause();
        }
        return;
      }

      rafId = requestAnimationFrame(syncTick);
    };

    rafId = requestAnimationFrame(syncTick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, rate, durationMs, seekAllVideos]);

  const togglePlay = () => {
    setHighlightKey(null);
    if (!playing && playheadMs >= durationMs - 50) {
      seekAllVideos(0);
    }
    setPlaying((prev) => !prev);
  };

  const handleScrub = (ms: number) => {
    setPlaying(false);
    setHighlightKey(null);
    seekAllVideos(ms);
  };

  const jumpToSegment = (segment: DriveSegment) => {
    setPlaying(false);
    setHighlightKey(segment.key);
    seekAllVideos(segment.ms);
  };

  const throttle = interpolate(log.throttleSeries, log.dtMs, playheadMs);
  const brake = interpolate(log.brakeSeries, log.dtMs, playheadMs);
  const speed = interpolate(log.speedSeries, log.dtMs, playheadMs);
  const marks = drive.segments.map((seg) => ({ key: seg.key, ms: seg.ms }));

  return (
    <div className="space-y-5">
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-muted">
              {drive.dateLabel} {drive.timeLabel} · {drive.distanceKm}km · {drive.durationLabel}
            </p>
            <h2 className="mt-1 text-xl font-extrabold">{drive.routeLabel}</h2>
          </div>
          <span className="rounded-xl bg-[#eef5ff] px-3.5 py-2 text-sm font-black text-brand">
            주행 점수 {drive.score}점
          </span>
        </div>

        <div
          className={`mt-5 grid gap-3 ${
            expandedChannel ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1 lg:grid-cols-3"
          }`}
        >
          {CHANNELS.map((ch) => {
            const isExpanded = expandedChannel === ch.key;
            return (
              <div
                key={ch.key}
                className={`overflow-hidden rounded-xl border border-[#243c5d] bg-[#07182c] text-white ${
                  isExpanded ? "lg:col-span-2" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
                  <span className="text-xs font-bold">{ch.label}</span>
                  <button
                    type="button"
                    onClick={() => setExpandedChannel(isExpanded ? null : ch.key)}
                    className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/85 transition hover:bg-white/20"
                  >
                    {isExpanded ? "기본 크기" : "확대"}
                  </button>
                </div>
                <div className="relative aspect-video bg-black">
                  <video
                    ref={(el) => {
                      videoRefs.current[ch.key] = el;
                    }}
                    src={ch.url}
                    muted
                    playsInline
                    preload="auto"
                    data-channel={ch.key}
                    className="size-full object-contain"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 rounded-2xl border border-line bg-[#f8fafc] p-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? "일시 정지" : "전체 재생"}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-white shadow-sm transition hover:bg-brand-hover"
            >
              {playing ? <PauseIcon className="size-4" /> : <PlayIcon className="size-4" />}
            </button>

            <input
              type="range"
              aria-label="주행 영상 재생 위치"
              min={0}
              max={Math.round(durationMs)}
              step={16}
              value={Math.round(playheadMs)}
              onChange={(e) => handleScrub(Number(e.target.value))}
              className="min-w-[160px] flex-1 accent-brand"
            />

            <span className="text-xs font-bold text-ink tabular-nums">
              {formatClock(playheadMs)} / {formatClock(durationMs)}
            </span>

            <div className="flex items-center gap-1 rounded-lg border border-line bg-white p-1">
              <button
                type="button"
                onClick={() => handleScrub(playheadMs - 100)}
                className="rounded px-2 py-1 text-[11px] font-bold text-muted hover:bg-canvas hover:text-ink"
              >
                -0.1초
              </button>
              <button
                type="button"
                onClick={() => handleScrub(playheadMs + 100)}
                className="rounded px-2 py-1 text-[11px] font-bold text-muted hover:bg-canvas hover:text-ink"
              >
                +0.1초
              </button>
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-line bg-white p-1">
              {RATES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRate(r)}
                  className={`rounded px-2 py-1 text-[11px] font-bold ${
                    rate === r ? "bg-brand text-white" : "text-muted hover:text-ink"
                  }`}
                >
                  {r}×
                </button>
              ))}
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line/80 pt-3">
            <div className="rounded-xl bg-white px-3.5 py-2.5">
              <dt className="text-[11px] text-muted">가속</dt>
              <dd className="mt-1 text-lg font-black text-data tabular-nums">
                {throttle.toFixed(1)}%
              </dd>
            </div>
            <div className="rounded-xl bg-white px-3.5 py-2.5">
              <dt className="text-[11px] text-muted">브레이크</dt>
              <dd className="mt-1 text-lg font-black text-alert tabular-nums">
                {brake.toFixed(1)}%
              </dd>
            </div>
            <div className="rounded-xl bg-white px-3.5 py-2.5">
              <dt className="text-[11px] text-muted">속도</dt>
              <dd className="mt-1 text-lg font-black text-ink tabular-nums">
                {speed.toFixed(1)} <span className="text-xs font-semibold text-muted">km/h</span>
              </dd>
            </div>
          </dl>
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="페달 · 속도 기록"
          action={
            <div className="flex items-center gap-4 text-xs font-semibold text-muted">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-data" />
                가속
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-alert" />
                브레이크
              </span>
            </div>
          }
        />
        <div className="space-y-4">
          <TimeChart
            title="페달 조작량 (%)"
            ariaLabel="가속 및 브레이크 페달 조작량 그래프"
            dtMs={log.dtMs}
            series={[
              { key: "throttle", values: log.throttleSeries, color: "#246CE2" },
              { key: "brake", values: log.brakeSeries, color: "#E24054" },
            ]}
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            height={210}
            marks={marks}
            zeroMs={0}
            playheadMs={playheadMs}
            onScrub={handleScrub}
            showMarkLabels
            showTimeAxis
            bands={bands}
            highlightKey={highlightKey}
          />
          <TimeChart
            title="주행 속도 (km/h)"
            ariaLabel="주행 속도 그래프"
            dtMs={log.dtMs}
            series={[{ key: "speed", values: log.speedSeries, color: "#475569" }]}
            domain={[0, 50]}
            ticks={[0, 25, 50]}
            height={88}
            marks={marks}
            zeroMs={0}
            playheadMs={playheadMs}
            onScrub={handleScrub}
            bands={bands}
            highlightKey={highlightKey}
          />
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="주요 구간" />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {drive.segments.map((seg) => {
            const active = highlightKey === seg.key || (playheadMs >= seg.ms && playheadMs <= seg.endMs);
            return (
              <div key={seg.id} className="group relative">
                <button
                  type="button"
                  onClick={() => jumpToSegment(seg)}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    active
                      ? "border-brand bg-[#f2f7ff] shadow-[0_6px_18px_rgba(36,108,226,.1)]"
                      : seg.deduction
                        ? "border-[#f3c5cc] bg-[#fff9fa] hover:border-alert"
                        : "border-line bg-white hover:border-[#c3d4ec]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${segmentTone(
                        seg.kind,
                      )}`}
                    >
                      {seg.key} · {formatClock(seg.ms)}
                    </span>
                    <div className="flex items-center gap-2">
                      {seg.deduction && (
                        <span className="rounded-full bg-alert px-2 py-0.5 text-[10px] font-extrabold text-white tabular-nums">
                          -{seg.deduction.points}점
                        </span>
                      )}
                      <span className="text-[11px] font-bold text-brand">이동 →</span>
                    </div>
                  </div>
                  <h3 className="mt-2.5 text-sm font-extrabold text-ink">{seg.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{seg.summary}</p>
                </button>
                {seg.deduction && (
                  <div
                    role="tooltip"
                    className="pointer-events-none absolute right-2 bottom-full z-20 mb-2 w-64 rounded-xl bg-navy px-3.5 py-2.5 text-xs text-white opacity-0 shadow-lg transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100"
                  >
                    <p className="font-extrabold text-[#ff9ca9]">
                      {seg.deduction.domain} -{seg.deduction.points}점
                    </p>
                    <p className="mt-1 leading-relaxed text-white/85">{seg.deduction.reason}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
