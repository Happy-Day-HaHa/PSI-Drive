"use client";

import { useWidth } from "@/components/useWidth";
import type { ThrottlePoint } from "@/lib/pedal-serial";

type Props = {
  points: ThrottlePoint[];
  windowSec?: number;
  nowMs: number;
};

const LEFT = 40;
const RIGHT = 14;
const TOP = 12;
const BOTTOM = 24;
const PLOT_HEIGHT = 180;
const Y_TICKS = [0, 25, 50, 75, 100];

export function RealtimeThrottleChart({ points, windowSec = 15, nowMs }: Props) {
  const { ref, width } = useWidth(640);
  const innerWidth = Math.max(width - LEFT - RIGHT, 80);
  const fullHeight = TOP + PLOT_HEIGHT + BOTTOM;
  const windowMs = windowSec * 1000;
  const startMs = nowMs - windowMs;

  const x = (timeMs: number) => {
    const ratio = (timeMs - startMs) / windowMs;
    return LEFT + Math.min(1, Math.max(0, ratio)) * innerWidth;
  };
  const y = (throttle: number) => TOP + (1 - Math.min(100, Math.max(0, throttle)) / 100) * PLOT_HEIGHT;

  const visiblePoints = points.filter((point) => point.timeMs >= startMs);

  const linePath = visiblePoints
    .map((point, index) => `${index === 0 ? "M" : "L"}${x(point.timeMs).toFixed(1)} ${y(point.throttle).toFixed(1)}`)
    .join(" ");

  const areaPath =
    visiblePoints.length >= 2
      ? `${linePath} L${x(visiblePoints[visiblePoints.length - 1].timeMs).toFixed(1)} ${y(0).toFixed(1)} L${x(visiblePoints[0].timeMs).toFixed(1)} ${y(0).toFixed(1)} Z`
      : "";

  const latest = visiblePoints.at(-1) ?? null;

  const xTicks: number[] = [];
  const stepSec = windowSec <= 15 ? 3 : 5;
  for (let sec = -windowSec; sec <= 0; sec += stepSec) {
    xTicks.push(sec);
  }

  return (
    <div
      ref={ref}
      data-testid="realtime-throttle-chart"
      data-point-count={visiblePoints.length}
      data-latest-throttle={latest ? latest.throttle.toFixed(1) : "0.0"}
    >
      <svg
        width={width}
        height={fullHeight}
        role="img"
        aria-label={`최근 ${windowSec}초 액셀 페달 조작량 실시간 그래프`}
        className="block max-w-full"
      >
        <defs>
          <linearGradient id="throttleAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Y축 눈금 */}
        {Y_TICKS.map((tick) => (
          <g key={tick}>
            <line
              x1={LEFT}
              x2={width - RIGHT}
              y1={y(tick)}
              y2={y(tick)}
              stroke="var(--color-line)"
              strokeDasharray={tick === 0 ? undefined : "3 3"}
            />
            <text
              x={LEFT - 8}
              y={y(tick) + 4}
              textAnchor="end"
              className="fill-muted text-[11px] tabular-nums"
            >
              {tick}%
            </text>
          </g>
        ))}

        {/* X축 눈금 */}
        {xTicks.map((sec) => {
          const tickX = LEFT + ((sec + windowSec) / windowSec) * innerWidth;
          return (
            <text
              key={sec}
              x={tickX}
              y={fullHeight - 6}
              textAnchor={sec === 0 ? "end" : sec === -windowSec ? "start" : "middle"}
              className="fill-muted text-[11px] tabular-nums"
            >
              {sec === 0 ? "현재" : `${sec}초`}
            </text>
          );
        })}

        {/* 데이터 영역 및 선 */}
        {areaPath && <path d={areaPath} fill="url(#throttleAreaGrad)" />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--color-brand)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* 최신 포인트 */}
        {latest && (
          <circle
            cx={x(latest.timeMs)}
            cy={y(latest.throttle)}
            r="4.5"
            fill="var(--color-brand)"
            stroke="var(--color-card)"
            strokeWidth="2"
          />
        )}
      </svg>
    </div>
  );
}
