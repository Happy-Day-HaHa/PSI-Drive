"use client";

type Props = {
  throttle: number; // 0 ~ 100
  pressed: boolean;
  roll: number | null;
};

const MAX_ROTATION_DEG = 30;

export function AccelPedalAnimation({ throttle, pressed, roll }: Props) {
  const clamped = Math.min(100, Math.max(0, throttle));
  // 0%일 때 0도, 100%일 때 앞으로 30도 회전(눌림)
  const rotation = -(clamped / 100) * MAX_ROTATION_DEG;
  const activeColor = clamped >= 85 ? "var(--color-alert)" : pressed ? "var(--color-brand)" : "var(--color-compare)";

  // 피벗 (140, 44), 암 길이 136 기준 궤적 호 계산
  const pivotX = 140;
  const pivotY = 44;
  const armRadius = 112;
  const startAngleRad = (118 * Math.PI) / 180;
  const currentAngleRad = ((118 - (clamped / 100) * MAX_ROTATION_DEG) * Math.PI) / 180;
  const fullAngleRad = ((118 - MAX_ROTATION_DEG) * Math.PI) / 180;

  const arcStartX = pivotX + Math.cos(startAngleRad) * armRadius;
  const arcStartY = pivotY + Math.sin(startAngleRad) * armRadius;
  const arcCurrentX = pivotX + Math.cos(currentAngleRad) * armRadius;
  const arcCurrentY = pivotY + Math.sin(currentAngleRad) * armRadius;
  const arcFullX = pivotX + Math.cos(fullAngleRad) * armRadius;
  const arcFullY = pivotY + Math.sin(fullAngleRad) * armRadius;

  return (
    <div
      className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between"
      data-testid="accel-pedal-animation"
      data-throttle={clamped.toFixed(1)}
      data-pressed={pressed ? "true" : "false"}
    >
      <div className="flex-1">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                pressed
                  ? "bg-brand/12 text-brand"
                  : "bg-track text-muted"
              }`}
            >
              <span
                className={`size-2 rounded-full ${
                  pressed ? "bg-brand" : "bg-compare"
                }`}
              />
              {pressed ? "액셀 조작 중" : "미조작 (OFF)"}
            </span>
            {roll !== null && (
              <span className="text-xs font-medium text-muted tabular-nums">
                Roll {roll.toFixed(2)}°
              </span>
            )}
          </div>
          <span className="text-2xl font-bold tracking-tight tabular-nums" style={{ color: pressed ? activeColor : "var(--color-ink)" }}>
            {clamped.toFixed(1)}
            <span className="ml-0.5 text-sm font-medium text-muted">%</span>
          </span>
        </div>

        <div className="rounded-xl border border-line/80 bg-canvas/70 px-4 py-3">
          <svg
            viewBox="0 0 260 210"
            className="mx-auto block h-[200px] w-full max-w-[280px]"
            role="img"
            aria-label={`액셀 페달 ${pressed ? "조작 중" : "미조작"}, 조작량 ${clamped.toFixed(1)}%`}
          >
            {/* 바닥선 및 벽면 가이드 */}
            <line x1="20" y1="190" x2="240" y2="190" stroke="var(--color-line)" strokeWidth="2" />
            <rect x="200" y="168" width="16" height="22" rx="3" fill="var(--color-track)" stroke="var(--color-line)" />
            <text x="208" y="162" textAnchor="middle" className="fill-muted text-[9px] font-semibold">
              FULL
            </text>

            {/* 전체 이동 궤적 가이드 호 */}
            <path
              d={`M ${arcStartX.toFixed(1)} ${arcStartY.toFixed(1)} A ${armRadius} ${armRadius} 0 0 0 ${arcFullX.toFixed(1)} ${arcFullY.toFixed(1)}`}
              fill="none"
              stroke="var(--color-line)"
              strokeWidth="4"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />

            {/* 현재 조작량 궤적 호 */}
            {clamped > 0 && (
              <path
                d={`M ${arcStartX.toFixed(1)} ${arcStartY.toFixed(1)} A ${armRadius} ${armRadius} 0 0 0 ${arcCurrentX.toFixed(1)} ${arcCurrentY.toFixed(1)}`}
                fill="none"
                stroke={activeColor}
                strokeWidth="5"
                strokeLinecap="round"
              />
            )}

            {/* 상단 마운트 브래킷 */}
            <rect x="116" y="14" width="48" height="24" rx="6" fill="var(--color-navy)" />
            <circle cx={pivotX} cy={pivotY} r="10" fill="var(--color-card)" stroke="var(--color-navy)" strokeWidth="3" />

            {/* 회전하는 액셀 페달 암 + 패드 */}
            <g
              transform={`rotate(${rotation.toFixed(2)} ${pivotX} ${pivotY})`}
              style={{ transition: "transform 40ms linear" }}
            >
              {/* 페달 암 */}
              <path
                d="M 140 44 L 116 126 L 94 156"
                fill="none"
                stroke="var(--color-ink)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* MPU-6050 센서 부착 표시 */}
              <rect
                x="112"
                y="84"
                width="18"
                height="10"
                rx="2"
                transform="rotate(16 121 89)"
                fill="var(--color-brand)"
              />
              {/* 액셀 페달 패드 */}
              <rect
                x="72"
                y="138"
                width="16"
                height="48"
                rx="5"
                transform="rotate(28 80 162)"
                fill={activeColor}
                stroke="var(--color-navy)"
                strokeWidth="2"
              />
            </g>

            {/* 피벗 중심점 */}
            <circle cx={pivotX} cy={pivotY} r="3.5" fill="var(--color-navy)" />

            <text x="64" y="182" textAnchor="middle" className="fill-muted text-[9px] font-semibold">
              OFF (0%)
            </text>
          </svg>
        </div>
      </div>

      {/* 세로 조작량 게이지 */}
      <div className="flex flex-row items-center gap-3 sm:w-20 sm:flex-col">
        <span className="text-xs font-semibold text-muted">스로틀</span>
        <div className="relative h-6 flex-1 overflow-hidden rounded-full border border-line bg-track sm:h-48 sm:w-7 sm:flex-none">
          {/* 데스크톱 세로 바 */}
          <div
            className="absolute inset-x-0 bottom-0 hidden rounded-full transition-[height] duration-75 sm:block"
            style={{
              height: `${clamped}%`,
              backgroundColor: activeColor,
            }}
          />
          {/* 모바일 가로 바 */}
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-75 sm:hidden"
            style={{
              width: `${clamped}%`,
              backgroundColor: activeColor,
            }}
          />
        </div>
        <span className="w-12 text-right text-xs font-bold tabular-nums text-ink sm:w-auto sm:text-center">
          {Math.round(clamped)}%
        </span>
      </div>
    </div>
  );
}
