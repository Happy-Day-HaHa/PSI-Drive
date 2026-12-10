"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BASELINE_SUMMARY,
  PRIOR_DRIVES,
  SESSION_CSV_URL,
  SESSION_VIDEO_URLS,
  analyzePedalLog,
  parsePedalCsv60Fps,
  type AnalyzedFinevuSession,
  type DomainScore,
  type DriveRecord,
} from "@/lib/finevu-session";

export type SyncStatus = "pending" | "syncing" | "synced" | "error";

type DriveStoreValue = {
  syncStatus: SyncStatus;
  syncStep: string;
  syncProgress: number;
  syncError: string | null;
  syncedSession: AnalyzedFinevuSession | null;
  drives: DriveRecord[];
  totalDrives: number;
  totalDistanceKm: number;
  overallScore: number;
  scoreDelta: number;
  avgTransitionMs: number;
  overlapCount: number;
  overlapMs: number;
  domains: DomainScore[];
  weeklyTrendLabels: string[];
  weeklyTrendScores: number[];
  startSync: () => Promise<void>;
  resetSync: () => void;
};

const STORAGE_KEY = "psi_drive_synced_v1";

const DriveStoreContext = createContext<DriveStoreValue | null>(null);

function preloadVideoMetadata(url: string): Promise<void> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeAttribute("src");
      video.load();
      resolve();
    };
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = finish;
    video.onerror = finish;
    video.src = url;
    window.setTimeout(finish, 2500);
  });
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

export function DriveStoreProvider({ children }: { children: ReactNode }) {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("pending");
  const [syncStep, setSyncStep] = useState<string>("");
  const [syncProgress, setSyncProgress] = useState<number>(0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncedSession, setSyncedSession] = useState<AnalyzedFinevuSession | null>(null);
  const syncingRef = useRef(false);

  const loadAndAnalyze = useCallback(async (withProgress: boolean) => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncError(null);

    try {
      if (withProgress) {
        setSyncStatus("syncing");
        setSyncStep("주행 영상 불러오는 중");
        setSyncProgress(20);
      }

      const [csvResponse] = await Promise.all([
        fetch(SESSION_CSV_URL, { cache: "no-store" }),
        preloadVideoMetadata(SESSION_VIDEO_URLS.front),
        preloadVideoMetadata(SESSION_VIDEO_URLS.rear),
        preloadVideoMetadata(SESSION_VIDEO_URLS.pedal),
        withProgress ? sleep(450) : Promise.resolve(),
      ]);

      if (!csvResponse.ok) {
        throw new Error(`주행 데이터를 불러오지 못했습니다 (${csvResponse.status})`);
      }

      if (withProgress) {
        setSyncStep("주행 기록 정리 중");
        setSyncProgress(64);
        await sleep(450);
      }

      const csvText = await csvResponse.text();
      const parsedLog = parsePedalCsv60Fps(csvText);
      const analyzed = analyzePedalLog(parsedLog);

      if (withProgress) {
        setSyncStep("점수 반영 중");
        setSyncProgress(92);
        await sleep(350);
      }

      setSyncedSession(analyzed);
      setSyncProgress(100);
      setSyncStep("동기화 완료");
      setSyncStatus("synced");
      try {
        window.sessionStorage.setItem(STORAGE_KEY, "1");
      } catch {
        // sessionStorage 접근 불가 환경 무시
      }
    } catch (error) {
      setSyncStatus("error");
      setSyncError(error instanceof Error ? error.message : "동기화 중 오류가 발생했습니다.");
    } finally {
      syncingRef.current = false;
    }
  }, []);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(STORAGE_KEY) === "1") {
        void loadAndAnalyze(false);
      }
    } catch {
      // ignore storage errors
    }
  }, [loadAndAnalyze]);

  const startSync = useCallback(async () => {
    await loadAndAnalyze(true);
  }, [loadAndAnalyze]);

  const resetSync = useCallback(() => {
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setSyncedSession(null);
    setSyncStatus("pending");
    setSyncStep("");
    setSyncProgress(0);
    setSyncError(null);
  }, []);

  const value = useMemo<DriveStoreValue>(() => {
    const drives = syncedSession ? [syncedSession.drive, ...PRIOR_DRIVES] : PRIOR_DRIVES;
    const totalDrives = syncedSession ? BASELINE_SUMMARY.drives + 1 : BASELINE_SUMMARY.drives;
    const totalDistanceKm = syncedSession
      ? Math.round((BASELINE_SUMMARY.distanceKm + syncedSession.drive.distanceKm) * 10) / 10
      : BASELINE_SUMMARY.distanceKm;

    const domains = syncedSession ? syncedSession.domainScores : BASELINE_SUMMARY.domains;
    const weighted = Math.round(domains.reduce((sum, d) => sum + d.score * d.weight, 0));
    const overallScore = syncedSession ? weighted : BASELINE_SUMMARY.overallScore;
    const scoreDelta = overallScore - BASELINE_SUMMARY.overallScore;

    const avgTransitionMs = syncedSession
      ? Math.round((BASELINE_SUMMARY.avgTransitionMs * 4 + syncedSession.metrics.avgTransitionMs) / 5)
      : BASELINE_SUMMARY.avgTransitionMs;

    const overlapCount = syncedSession
      ? BASELINE_SUMMARY.overlapCount + syncedSession.metrics.overlapCount
      : BASELINE_SUMMARY.overlapCount;
    const overlapMs = syncedSession
      ? BASELINE_SUMMARY.overlapMs + syncedSession.metrics.overlapMs
      : BASELINE_SUMMARY.overlapMs;

    const weeklyTrendLabels = syncedSession
      ? [...BASELINE_SUMMARY.weeklyTrendLabels, "11.07"]
      : BASELINE_SUMMARY.weeklyTrendLabels;
    const weeklyTrendScores = syncedSession
      ? [...BASELINE_SUMMARY.weeklyTrendScores, overallScore]
      : BASELINE_SUMMARY.weeklyTrendScores;

    return {
      syncStatus,
      syncStep,
      syncProgress,
      syncError,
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
      startSync,
      resetSync,
    };
  }, [resetSync, startSync, syncError, syncProgress, syncStatus, syncStep, syncedSession]);

  return <DriveStoreContext.Provider value={value}>{children}</DriveStoreContext.Provider>;
}

export function useDriveStore() {
  const ctx = useContext(DriveStoreContext);
  if (!ctx) {
    throw new Error("useDriveStore must be used within DriveStoreProvider");
  }
  return ctx;
}
