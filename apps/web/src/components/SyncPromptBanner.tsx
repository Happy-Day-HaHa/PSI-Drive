"use client";

import Link from "next/link";
import { ChevronIcon } from "@/components/Icons";
import { useDriveStore } from "@/lib/drive-store";
import { PENDING_DRIVE_INFO } from "@/lib/finevu-session";

export function SyncPromptBanner({ showViewDriveLink = true }: { showViewDriveLink?: boolean }) {
  const { syncStatus, syncStep, syncProgress, syncError, syncedSession, startSync } = useDriveStore();

  if (syncStatus === "syncing") {
    return (
      <section
        aria-live="polite"
        className="rounded-2xl border border-[#bfd4f6] bg-[#f4f8fe] p-5 shadow-[0_10px_28px_rgba(23,63,115,.06)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-brand">동기화 중</p>
            <h2 className="mt-1 text-base font-extrabold text-ink">{syncStep}</h2>
          </div>
          <span className="text-sm font-black text-brand tabular-nums">{syncProgress}%</span>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white">
          <div
            className="h-full rounded-full bg-brand transition-[width] duration-300"
            style={{ width: `${syncProgress}%` }}
          />
        </div>
      </section>
    );
  }

  if (syncStatus === "error") {
    return (
      <section
        role="alert"
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#f5d0d5] bg-[#fff5f6] p-5"
      >
        <div>
          <p className="text-xs font-bold text-alert">동기화 실패</p>
          <p className="mt-1 text-sm font-bold text-ink">{syncError ?? "주행 기록을 불러오지 못했습니다."}</p>
        </div>
        <button
          type="button"
          onClick={() => void startSync()}
          className="rounded-xl bg-alert px-4 py-2.5 text-xs font-bold text-white"
        >
          다시 시도
        </button>
      </section>
    );
  }

  if (syncStatus === "synced" && syncedSession) {
    return (
      <section
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#bfe6d5] bg-[#effaf5] p-5"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-good" />
            <p className="text-xs font-bold text-good">동기화 완료</p>
          </div>
          <h2 className="mt-1 text-base font-extrabold text-ink">
            {syncedSession.drive.dateLabel} {syncedSession.drive.timeLabel} · {syncedSession.drive.routeLabel}
          </h2>
          <p className="mt-1 text-xs font-semibold text-muted">
            주행 점수 <strong className="text-ink">{syncedSession.drive.score}점</strong>
          </p>
        </div>
        {showViewDriveLink && (
          <Link
            href={`/events?drive=${syncedSession.drive.id}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-good px-4 py-3 text-xs font-bold text-white transition hover:opacity-95"
          >
            주행 보기 <ChevronIcon className="size-3.5" />
          </Link>
        )}
      </section>
    );
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#f2d6a7] bg-[#fffaf0] p-5 shadow-[0_10px_28px_rgba(189,114,9,.08)]">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-caution" />
          <p className="text-xs font-bold text-caution">새 주행 1건</p>
        </div>
        <h2 className="mt-1 text-base font-extrabold text-ink">
          {PENDING_DRIVE_INFO.dateLabel} {PENDING_DRIVE_INFO.timeLabel} · {PENDING_DRIVE_INFO.routeLabel}
        </h2>
      </div>
      <button
        type="button"
        onClick={() => void startSync()}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand px-5 py-3 text-xs font-extrabold text-white shadow-[0_8px_20px_rgba(36,108,226,.22)] transition hover:bg-brand-hover active:translate-y-px"
      >
        새 주행 동기화 <ChevronIcon className="size-3.5" />
      </button>
    </section>
  );
}
