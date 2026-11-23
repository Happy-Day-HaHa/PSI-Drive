import type { Zone } from "@/lib/vision/types";

export const ZONE_COLORS: Record<Zone, string> = {
  accel: "#22c55e",
  brake: "#ef4444",
  between: "#94a3b8",
  ambiguous: "#f59e0b",
  unknown: "#64748b",
};

export const ZONE_LABELS: Record<Zone, string> = {
  accel: "가속페달",
  brake: "브레이크페달",
  between: "페달 사이 이동",
  ambiguous: "판별 불가 (두 페달 겹침)",
  unknown: "판별 불가 (추적 실패)",
};

export const STAGE_LABELS: Record<string, string> = {
  upload: "업로드",
  validate: "영상 확인",
  normalize: "분석용 변환",
  calibrate: "영역 지정 대기",
  queued: "분석 대기",
  tracking: "발 추적",
  events: "이벤트 계산",
  done: "완료",
  prepare: "영상 준비",
  analyze: "분석",
};

/** 00:02.10 형식 (분:초.1/100초) */
export function clock(us: number): string {
  const total = Math.max(0, us) / 1e6;
  const minutes = Math.floor(total / 60);
  const seconds = total - minutes * 60;
  return `${String(minutes).padStart(2, "0")}:${seconds.toFixed(2).padStart(5, "0")}`;
}

export function ms(us: number | null | undefined): string {
  if (us === null || us === undefined) return "–";
  return `${Math.round(us / 1000).toLocaleString("ko-KR")}ms`;
}

export function seconds(us: number | null | undefined, digits = 2): string {
  if (us === null || us === undefined) return "–";
  return `${(us / 1e6).toFixed(digits)}초`;
}

export function percent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) return "–";
  return `${(value * 100).toFixed(digits)}%`;
}

export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  return `${Math.max(1, Math.round(bytes / 1024))}KB`;
}

export function dateTime(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export const COMPONENT_LABELS: Record<string, string> = {
  target_accuracy: "목표 페달 선택 정확성",
  transition_time: "페달 전환 시간",
  movement_efficiency: "불필요한 발 이동 (경로 효율)",
  consistency: "반복 조작 일관성",
  unnecessary_movement: "불필요한 동작 (복귀·겹침·반복)",
};
