"use client";

import Link from "next/link";
import { Histogram } from "@/components/Histogram";
import { ChevronIcon } from "@/components/Icons";
import { SegmentBar, type Segment } from "@/components/SegmentBar";
import { SyncPromptBanner } from "@/components/SyncPromptBanner";
import { PageHeader, Panel, PanelHeader } from "@/components/ui";
import { useDriveStore } from "@/lib/drive-store";
import { BASELINE_SUMMARY } from "@/lib/finevu-session";

const ACCEL_COLOR = "#246CE2";
const BRAKE_COLOR = "#E24054";
const NEUTRAL = "#94A3B8";

export function PedalHabits() {
  const { syncStatus, syncedSession, avgTransitionMs, overlapCount, overlapMs, totalDrives } =
    useDriveStore();

  const isSynced = syncStatus === "synced" && syncedSession !== null;
  const usage = isSynced ? syncedSession.usage : BASELINE_SUMMARY.usage;
  const accelBins = isSynced ? syncedSession.throttleHistogram : BASELINE_SUMMARY.throttleHistogram;
  const brakeBins = isSynced ? syncedSession.brakeHistogram : BASELINE_SUMMARY.brakeHistogram;
  const transitionBins = isSynced
    ? syncedSession.transitionHistogram
    : BASELINE_SUMMARY.transitionHistogram;

  const maxThrottle = isSynced ? syncedSession.metrics.maxThrottlePct : 55;
  const maxBrake = isSynced ? syncedSession.metrics.maxBrakePct : 65;
  const brakeTransitions = isSynced ? syncedSession.metrics.brakeTransitionCount : 32;

  const usageSegments: Segment[] = [
    { key: "accel", label: "가속 페달", value: usage.accel, color: ACCEL_COLOR, onColor: "#FFFFFF" },
    { key: "coast", label: "페달 무입력", value: usage.coast, color: NEUTRAL, onColor: "#10223F" },
    { key: "brake", label: "브레이크", value: usage.brake, color: BRAKE_COLOR, onColor: "#FFFFFF" },
    { key: "overlap", label: "동시 입력", value: usage.overlap, color: "#7C3AED", onColor: "#FFFFFF" },
  ];

  return (
    <>
      <PageHeader
        title="운전 습관"
        description={isSynced ? syncedSession.drive.routeLabel : `최근 ${totalDrives}회 주행`}
        action={
          <Link
            href="/events"
            className="inline-flex items-center gap-1 rounded-xl border border-line bg-white px-4 py-2.5 text-xs font-bold text-ink transition hover:border-brand hover:text-brand"
          >
            주행 기록 <ChevronIcon className="size-3.5" />
          </Link>
        }
      />

      {syncStatus !== "synced" && <SyncPromptBanner />}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-2xl border border-line bg-white p-5">
          <p className="text-xs font-bold text-brand">평균 페달 전환</p>
          <p className="mt-2 text-3xl font-black tabular-nums">
            {isSynced ? syncedSession.metrics.avgTransitionMs : avgTransitionMs}
            <span className="ml-0.5 text-sm font-bold text-muted">ms</span>
          </p>
        </article>

        <article className="rounded-2xl border border-line bg-white p-5">
          <p className="text-xs font-bold text-alert">제동 전환</p>
          <p className="mt-2 text-3xl font-black tabular-nums">
            {brakeTransitions}
            <span className="ml-0.5 text-sm font-bold text-muted">회</span>
          </p>
        </article>

        <article className="rounded-2xl border border-line bg-white p-5">
          <p className="text-xs font-bold text-good">양 페달 동시 입력</p>
          <p className="mt-2 text-3xl font-black text-good tabular-nums">
            {overlapCount}
            <span className="ml-0.5 text-sm font-bold text-muted">회</span>
          </p>
          <p className="mt-1 text-xs text-muted">누적 {overlapMs}ms</p>
        </article>

        <article className="rounded-2xl border border-line bg-white p-5">
          <p className="text-xs font-bold text-ink">최대 조작량</p>
          <p className="mt-2 text-2xl font-black tabular-nums">
            <span className="text-data">{maxThrottle}%</span>
            <span className="mx-1.5 text-sm text-muted">/</span>
            <span className="text-alert">{maxBrake}%</span>
          </p>
        </article>
      </section>

      <Panel>
        <PanelHeader title="페달 사용 비중" />
        <SegmentBar segments={usageSegments} unit="%" ariaLabel="페달 사용 비중" />
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel>
          <PanelHeader title="가속 페달 조작량 분포" />
          <Histogram
            bins={accelBins}
            color={ACCEL_COLOR}
            valueSuffix="%"
            xTitle="가속 조작량 (%)"
            ariaLabel="가속 페달 조작량 분포"
          />
        </Panel>

        <Panel>
          <PanelHeader title="브레이크 조작량 분포" />
          <Histogram
            bins={brakeBins}
            color={BRAKE_COLOR}
            valueSuffix="%"
            xTitle="브레이크 조작량 (%)"
            ariaLabel="브레이크 조작량 분포"
          />
        </Panel>
      </div>

      <Panel>
        <PanelHeader title="페달 전환 시간 분포" />
        <Histogram
          bins={transitionBins}
          color="#E8863A"
          valueSuffix="회"
          xTitle="전환 시간 (ms)"
          ariaLabel="페달 전환 시간 분포"
        />
      </Panel>
    </>
  );
}
