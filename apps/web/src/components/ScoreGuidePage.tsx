"use client";

import { HabitRadar } from "@/components/HabitRadar";
import { ScoreRing } from "@/components/ScoreRing";
import { PageHeader, Panel } from "@/components/ui";
import { useDriveStore } from "@/lib/drive-store";

export function ScoreGuidePage() {
  const { overallScore, totalDrives, totalDistanceKm, domains } = useDriveStore();

  return (
    <>
      <PageHeader title="점수 기준" description="100점 시작 · 감점 기준 초과 시 항목별 감점" />

      <section className="grid overflow-hidden rounded-[28px] bg-[linear-gradient(135deg,#10223f,#173f73_60%,#246ce2)] text-white shadow-[0_18px_44px_rgba(17,49,92,.2)] lg:grid-cols-[.8fr_1.2fr]">
        <div className="flex flex-col items-center justify-center p-7 sm:p-9">
          <ScoreRing score={overallScore} large />
          <p className="mt-3 text-sm font-bold text-blue-200">종합 운전 점수</p>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2 border-t border-white/10 p-6 text-center lg:border-t-0 lg:border-l">
          <div className="rounded-2xl bg-white/10 p-4">
            <p className="text-3xl font-black tabular-nums">{totalDrives}</p>
            <p className="mt-1 text-xs text-white/75">누적 주행</p>
          </div>
          <span className="text-xl text-white/35">→</span>
          <div className="rounded-2xl bg-white p-4 text-brand">
            <p className="text-3xl font-black tabular-nums">{totalDistanceKm}</p>
            <p className="mt-1 text-xs font-bold">총 주행 (km)</p>
          </div>
          <span className="text-xl text-white/35">→</span>
          <div className="rounded-2xl bg-white/10 p-4">
            <p className="text-3xl font-black tabular-nums">{overallScore}</p>
            <p className="mt-1 text-xs text-white/75">종합 점수</p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[.8fr_1.2fr]">
        <Panel>
          <h2 className="text-lg font-extrabold">영역별 균형</h2>
          <div className="mt-3">
            <HabitRadar domains={domains} />
          </div>
        </Panel>

        <div className="grid gap-3">
          {domains.map((domain) => (
            <article
              key={domain.key}
              className="rounded-2xl border border-line/90 p-5"
              style={{ backgroundColor: domain.soft }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold" style={{ color: domain.color }}>
                      {domain.label}
                    </h3>
                    <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-muted">
                      비중 {Math.round(domain.weight * 100)}%
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted">{domain.description}</p>
                </div>
                <span
                  className="text-3xl font-black tabular-nums"
                  style={{ color: domain.color }}
                >
                  {domain.score}
                </span>
              </div>

              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/80">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${domain.score}%`, backgroundColor: domain.color }}
                />
              </div>

              <ul className="mt-3 space-y-1 text-xs text-ink/80">
                {domain.rules.map((rule) => (
                  <li key={rule} className="flex items-start gap-1.5">
                    <span className="mt-1.5 size-1 shrink-0 rounded-full bg-muted" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
