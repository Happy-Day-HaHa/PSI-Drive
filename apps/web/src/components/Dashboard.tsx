"use client";

import Link from "next/link";
import { ChevronIcon } from "@/components/Icons";
import { LineChart, type Series } from "@/components/LineChart";
import { ScoreRing } from "@/components/ScoreRing";
import { SyncPromptBanner } from "@/components/SyncPromptBanner";
import { PageHeader, Panel, PanelHeader } from "@/components/ui";
import { useDriveStore } from "@/lib/drive-store";
import { DRIVER_ACCOUNT } from "@/lib/finevu-session";

export function Dashboard() {
  const {
    syncStatus,
    syncedSession,
    drives,
    totalDrives,
    totalDistanceKm,
    overallScore,
    scoreDelta,
    avgTransitionMs,
    overlapCount,
    overlapMs,
    domains,
    weeklyTrendLabels,
    weeklyTrendScores,
  } = useDriveStore();

  const trendSeries: Series[] = [
    {
      name: "운전 점수",
      values: weeklyTrendScores,
      color: "var(--color-data)",
      emphasized: true,
    },
  ];

  const isSynced = syncStatus === "synced" && syncedSession !== null;

  return (
    <>
      <PageHeader
        title="대시보드"
        description={`${DRIVER_ACCOUNT.name} · ${DRIVER_ACCOUNT.vehicleModel} (${DRIVER_ACCOUNT.plate}) · 누적 ${totalDrives}회 · ${totalDistanceKm}km`}
        action={
          <Link
            href="/events"
            className="inline-flex items-center gap-1 rounded-xl border border-line bg-white px-4 py-2.5 text-xs font-bold text-ink transition hover:border-[#bfd4f6] hover:text-brand"
          >
            주행 기록 <ChevronIcon className="size-3.5" />
          </Link>
        }
      />

      <SyncPromptBanner />

      <section className="grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
        <article className="relative grid min-h-[280px] overflow-hidden rounded-[28px] bg-[linear-gradient(145deg,#10223f,#173f73_62%,#246ce2)] p-6 text-white shadow-[0_18px_44px_rgba(17,49,92,.2)] sm:grid-cols-[auto_1fr] sm:items-center sm:gap-8 sm:p-8">
          <span
            className="absolute -right-20 -bottom-24 size-72 rounded-full border-[36px] border-white/5"
            aria-hidden
          />
          <div className="relative flex justify-center">
            <ScoreRing score={overallScore} large />
          </div>
          <div className="relative text-center sm:text-left">
            <p className="text-xs font-bold text-blue-200">
              {isSynced ? `최신 주행 반영 (+${scoreDelta}점)` : `누적 ${totalDrives}회`}
            </p>
            <h2 className="mt-2 text-3xl font-black">종합 점수 {overallScore}점</h2>
            {isSynced && (
              <p className="mt-2 text-sm text-white/80">
                {syncedSession.drive.routeLabel} · {syncedSession.drive.score}점
              </p>
            )}
            <div className="mt-5 flex flex-wrap justify-center gap-2 sm:justify-start">
              <Link
                href="/score-guide"
                className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-2 text-xs font-bold text-brand"
              >
                점수 기준 <ChevronIcon className="size-3" />
              </Link>
              <Link
                href="/pedal"
                className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white"
              >
                운전 습관
              </Link>
            </div>
          </div>
        </article>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <article className="flex items-center justify-between rounded-2xl border border-[#d7e5f8] bg-[#f4f8fe] p-5">
            <div>
              <p className="text-[11px] font-bold text-brand">평균 페달 전환 시간</p>
              <h2 className="mt-1 text-lg font-extrabold text-ink">가속 ↔ 브레이크</h2>
              <p className="mt-1 text-xs text-muted">
                {isSynced
                  ? `최근 주행 ${syncedSession.metrics.avgTransitionMs}ms`
                  : "권장 350ms 이내"}
              </p>
            </div>
            <p className="text-3xl font-black text-brand tabular-nums sm:text-4xl">
              {avgTransitionMs}
              <span className="ml-0.5 text-sm font-bold">ms</span>
            </p>
          </article>

          <article className="flex items-center justify-between rounded-2xl border border-[#cfe8dc] bg-[#effaf5] p-5">
            <div>
              <p className="text-[11px] font-bold text-good">페달 오조작 감지</p>
              <h2 className="mt-1 text-lg font-extrabold text-ink">양 페달 동시 입력</h2>
              <p className="mt-1 text-xs text-muted">누적 {overlapMs}ms</p>
            </div>
            <p className="text-3xl font-black text-good tabular-nums sm:text-4xl">
              {overlapCount}
              <span className="ml-0.5 text-sm font-bold">회</span>
            </p>
          </article>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
        <Panel>
          <PanelHeader title="영역별 점수" />
          <div className="space-y-5">
            {domains.map((domain) => (
              <div
                key={domain.key}
                className="grid grid-cols-[108px_1fr_44px] items-center gap-3 sm:grid-cols-[136px_1fr_48px]"
              >
                <div>
                  <p className="text-sm font-bold text-ink">{domain.label}</p>
                  <p className="mt-0.5 hidden text-[11px] text-muted sm:block">
                    반영 {Math.round(domain.weight * 100)}%
                  </p>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-[#edf1f5]">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${domain.score}%`, backgroundColor: domain.color }}
                  />
                </div>
                <p className="text-right text-lg font-black tabular-nums" style={{ color: domain.color }}>
                  {domain.score}
                </p>
              </div>
            ))}
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="최근 점수 추이"
            description={`${weeklyTrendLabels[0]} ~ ${weeklyTrendLabels[weeklyTrendLabels.length - 1]}`}
            action={
              isSynced ? (
                <span className="rounded-full bg-[#effaf5] px-3 py-1 text-xs font-bold text-good">
                  +{scoreDelta}점
                </span>
              ) : undefined
            }
          />
          <LineChart
            labels={weeklyTrendLabels}
            series={trendSeries}
            height={210}
            domain={[60, 100]}
            ticks={[60, 70, 80, 90, 100]}
            ariaLabel="기간별 운전 점수 추이 그래프"
          />
        </Panel>
      </section>

      <Panel>
        <PanelHeader title="최근 주행 기록" />
        <ul className="divide-y divide-line">
          {drives.map((drive) => (
            <li key={drive.id}>
              <Link
                href={`/events?drive=${drive.id}`}
                className="flex flex-wrap items-center justify-between gap-4 py-3.5 transition hover:bg-canvas/70 sm:px-2"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {drive.isLiveSession && (
                      <span className="rounded-full bg-[#eef5ff] px-2.5 py-0.5 text-[10px] font-extrabold text-brand">
                        신규
                      </span>
                    )}
                    <span className="text-xs font-semibold text-muted">
                      {drive.dateLabel} {drive.timeLabel}
                    </span>
                    <span className="text-xs text-muted">· {drive.durationLabel}</span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-ink">{drive.routeLabel}</p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="hidden text-right text-xs text-muted sm:block">
                    <p>전환 {drive.avgTransitionMs}ms</p>
                    <p className="mt-0.5">{drive.distanceKm}km</p>
                  </div>
                  <span className="rounded-xl bg-track px-3 py-1.5 text-sm font-black text-brand tabular-nums">
                    {drive.score}점
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
