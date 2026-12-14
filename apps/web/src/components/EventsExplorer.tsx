"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { SyncPromptBanner } from "@/components/SyncPromptBanner";
import { ThreeChannelDriveView } from "@/components/ThreeChannelDriveView";
import { PageHeader, Panel } from "@/components/ui";
import { useDriveStore } from "@/lib/drive-store";
import type { DriveRecord } from "@/lib/finevu-session";

function HistoricalDriveCard({ drive }: { drive: DriveRecord }) {
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-muted">
            {drive.dateLabel} {drive.timeLabel} · {drive.distanceKm}km · {drive.durationLabel}
          </p>
          <h2 className="mt-1 text-xl font-extrabold text-ink">{drive.routeLabel}</h2>
        </div>
        <span className="rounded-xl bg-track px-3.5 py-2 text-sm font-black text-brand">
          {drive.score}점
        </span>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-canvas p-3.5">
          <dt className="text-xs text-muted">평균 페달 전환</dt>
          <dd className="mt-1 text-lg font-extrabold tabular-nums">{drive.avgTransitionMs}ms</dd>
        </div>
        <div className="rounded-xl bg-canvas p-3.5">
          <dt className="text-xs text-muted">최대 가속 조작량</dt>
          <dd className="mt-1 text-lg font-extrabold text-data tabular-nums">{drive.maxThrottlePct}%</dd>
        </div>
        <div className="rounded-xl bg-canvas p-3.5">
          <dt className="text-xs text-muted">최대 브레이크 조작량</dt>
          <dd className="mt-1 text-lg font-extrabold text-alert tabular-nums">{drive.maxBrakePct}%</dd>
        </div>
        <div className="rounded-xl bg-canvas p-3.5">
          <dt className="text-xs text-muted">양 페달 동시 입력</dt>
          <dd className="mt-1 text-lg font-extrabold text-good tabular-nums">{drive.overlapCount}회</dd>
        </div>
      </dl>

      <div className="mt-5">
        <h3 className="text-sm font-bold text-ink">주요 구간</h3>
        <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
          {drive.segments.map((seg) => (
            <div
              key={seg.id}
              tabIndex={seg.deduction ? 0 : undefined}
              className={`group relative rounded-xl border p-4 transition ${
                seg.deduction
                  ? "cursor-help border-[#f3c5cc] bg-[#fff9fa] hover:border-alert"
                  : "border-line bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-brand">{seg.key}</span>
                {seg.deduction && (
                  <span className="rounded-full bg-alert px-2 py-0.5 text-[10px] font-extrabold text-white tabular-nums">
                    -{seg.deduction.points}점
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm font-bold text-ink">{seg.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{seg.summary}</p>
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
          ))}
        </div>
      </div>
    </Panel>
  );
}

export function EventsExplorer() {
  const router = useRouter();
  const params = useSearchParams();
  const { syncStatus, syncedSession, drives } = useDriveStore();

  const requestedId = params.get("drive");
  const selectedDrive =
    drives.find((d) => d.id === requestedId) ??
    (syncedSession ? syncedSession.drive : drives[0]);

  const selectDrive = (id: string) => {
    router.replace(`/events?drive=${id}`, { scroll: false });
  };

  return (
    <div className="space-y-5">
      <PageHeader title="주행 기록" />

      {syncStatus !== "synced" && <SyncPromptBanner showViewDriveLink={false} />}

      <div className="grid gap-5 lg:grid-cols-[310px_minmax(0,1fr)] lg:items-start">
        <nav
          aria-label="주행 목록"
          className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_10px_28px_rgba(15,31,54,.04)] lg:sticky lg:top-6"
        >
          <div className="border-b border-line px-4 py-3.5">
            <p className="text-xs font-bold text-brand">주행 목록</p>
            <p className="mt-0.5 text-sm font-extrabold text-ink">총 {drives.length}건</p>
          </div>
          <ul className="divide-y divide-line">
            {drives.map((drive) => {
              const active = drive.id === selectedDrive.id;
              return (
                <li key={drive.id}>
                  <button
                    type="button"
                    aria-current={active ? "true" : undefined}
                    onClick={() => selectDrive(drive.id)}
                    className={`block w-full border-l-[3px] px-4 py-3.5 text-left transition ${
                      active
                        ? "border-brand bg-[#f2f7ff]"
                        : "border-transparent bg-white hover:bg-canvas"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-muted">
                        {drive.dateLabel} · {drive.timeLabel}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          drive.isLiveSession
                            ? "bg-brand text-white"
                            : "bg-track text-ink"
                        }`}
                      >
                        {drive.score}점
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-ink">{drive.routeLabel}</p>
                    <p className="mt-1 text-[11px] text-muted">
                      {drive.distanceKm}km · {drive.durationLabel}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="min-w-0">
          {selectedDrive.isLiveSession && syncedSession ? (
            <ThreeChannelDriveView session={syncedSession} />
          ) : (
            <div className="space-y-4">
              {syncedSession && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d7e5f8] bg-[#f4f8fe] px-4 py-3">
                  <p className="text-xs font-semibold text-ink">
                    최근 주행 · {syncedSession.drive.routeLabel}
                  </p>
                  <button
                    type="button"
                    onClick={() => selectDrive(syncedSession.drive.id)}
                    className="rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-white"
                  >
                    바로 보기
                  </button>
                </div>
              )}
              <HistoricalDriveCard drive={selectedDrive} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
