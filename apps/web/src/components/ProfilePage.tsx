"use client";

import Link from "next/link";
import { BatteryIcon, CameraIcon, ChevronIcon, UserIcon } from "@/components/Icons";
import { SyncPromptBanner } from "@/components/SyncPromptBanner";
import { PageHeader, Panel, PanelHeader } from "@/components/ui";
import { useDriveStore } from "@/lib/drive-store";
import { DRIVER_ACCOUNT } from "@/lib/finevu-session";

const HARDWARE_MODULES = [
  {
    id: "CAM",
    name: "주행 카메라",
    detail: "전방 · 후방 · 페달",
    status: "정상",
    kind: "camera" as const,
  },
  {
    id: "PED-ACC",
    name: "가속 페달 센서",
    detail: "연결됨",
    status: "정상",
    kind: "sensor" as const,
  },
  {
    id: "PED-BRK",
    name: "브레이크 페달 센서",
    detail: "연결됨",
    status: "정상",
    kind: "sensor" as const,
  },
  {
    id: "NET-MOD",
    name: "차량 통신",
    detail: "자동 전송 켜짐",
    status: "정상",
    kind: "sensor" as const,
  },
];

export function ProfilePage() {
  const { syncStatus, syncedSession, totalDrives, resetSync } = useDriveStore();

  return (
    <div className="space-y-5">
      <PageHeader
        title="차량·기기"
        description={`${DRIVER_ACCOUNT.name} · ${DRIVER_ACCOUNT.vehicleModel} (${DRIVER_ACCOUNT.plate})`}
      />

      <SyncPromptBanner />

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-[#eaf3ff] text-brand">
              <UserIcon className="size-6" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-ink">{DRIVER_ACCOUNT.name}</h2>
              <p className="mt-0.5 text-xs text-muted">{DRIVER_ACCOUNT.email}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg bg-canvas px-3 py-2 font-semibold text-ink">
              {DRIVER_ACCOUNT.plate}
            </span>
            <span className="rounded-lg bg-canvas px-3 py-2 font-semibold text-ink">
              누적 {totalDrives}회
            </span>
          </div>
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="연결 기기" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {HARDWARE_MODULES.map((mod) => (
            <article
              key={mod.id}
              className="rounded-xl border border-line bg-[#fbfcfe] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-9 items-center justify-center rounded-lg bg-white text-brand shadow-sm">
                  {mod.kind === "camera" ? (
                    <CameraIcon className="size-4" />
                  ) : (
                    <BatteryIcon className="size-4" />
                  )}
                </span>
                <span className="flex items-center gap-1 rounded-full bg-good-soft px-2.5 py-0.5 text-[11px] font-bold text-good">
                  <span className="size-1.5 rounded-full bg-good" />
                  {mod.status}
                </span>
              </div>
              <h3 className="mt-3 text-sm font-bold text-ink">{mod.name}</h3>
              <p className="mt-1 text-xs text-muted">{mod.detail}</p>
            </article>
          ))}
        </div>
      </Panel>

      {syncStatus === "synced" && syncedSession && (
        <Panel>
          <PanelHeader title="동기화 관리" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-ink">
                {syncedSession.drive.dateLabel} {syncedSession.drive.timeLabel} · {syncedSession.drive.routeLabel}
              </p>
              <p className="mt-0.5 text-xs text-muted">동기화 완료</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetSync}
                className="rounded-lg border border-line bg-white px-3.5 py-2 text-xs font-bold text-muted transition hover:border-brand hover:text-ink"
              >
                동기화 초기화
              </button>
              <Link
                href="/events"
                className="inline-flex items-center gap-1 rounded-lg bg-brand px-4 py-2 text-xs font-bold text-white"
              >
                주행 기록 <ChevronIcon className="size-3.5" />
              </Link>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
