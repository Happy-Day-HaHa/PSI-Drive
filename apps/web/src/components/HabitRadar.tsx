import type { DomainScore } from "@/lib/finevu-session";

const CENTER_X = 110;
const CENTER_Y = 118;
const RADIUS = 68;

function point(index: number, count: number, value: number) {
  const angle = -Math.PI / 2 + (index * Math.PI * 2) / count;
  return [
    CENTER_X + Math.cos(angle) * RADIUS * value,
    CENTER_Y + Math.sin(angle) * RADIUS * value,
  ] as const;
}

function polygon(count: number, value: number) {
  return Array.from({ length: count }, (_, index) => point(index, count, value).join(",")).join(" ");
}

export function HabitRadar({ domains }: { domains: DomainScore[] }) {
  const count = domains.length;
  const scorePoints = domains
    .map((domain, index) => point(index, count, domain.score / 100).join(","))
    .join(" ");

  return (
    <svg
      viewBox="-36 0 292 220"
      className="mx-auto w-full max-w-[340px]"
      role="img"
      aria-label={domains.map((domain) => `${domain.label} ${domain.score}점`).join(", ")}
    >
      {[0.25, 0.5, 0.75, 1].map((value) => (
        <polygon
          key={value}
          points={polygon(count, value)}
          fill="none"
          stroke="#dbe4ef"
          strokeWidth="1"
        />
      ))}
      {domains.map((domain, index) => {
        const [x, y] = point(index, count, 1);
        return <line key={domain.key} x1={CENTER_X} y1={CENTER_Y} x2={x} y2={y} stroke="#dbe4ef" />;
      })}
      <polygon
        points={scorePoints}
        fill="rgba(36,108,226,.18)"
        stroke="#246CE2"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {domains.map((domain, index) => {
        const [x, y] = point(index, count, domain.score / 100);
        return (
          <circle
            key={domain.key}
            cx={x}
            cy={y}
            r="4"
            fill={domain.color}
            stroke="white"
            strokeWidth="2"
          />
        );
      })}
      {domains.map((domain, index) => {
        const [lx, ly] = point(index, count, 1.24);
        const anchor = Math.abs(lx - CENTER_X) < 8 ? "middle" : lx > CENTER_X ? "start" : "end";
        const dy = ly < CENTER_Y - 30 ? -4 : ly > CENTER_Y + 30 ? 8 : 4;
        return (
          <text
            key={domain.key}
            x={lx}
            y={ly + dy}
            textAnchor={anchor}
            className="fill-ink text-[10px] font-bold"
          >
            {domain.shortLabel} {domain.score}
          </text>
        );
      })}
    </svg>
  );
}
