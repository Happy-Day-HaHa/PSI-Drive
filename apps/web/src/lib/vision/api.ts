// PSI Vision 분석 서버 호출. 웹은 정적 배포(Cloudflare Pages)이므로 영상 분석은 별도 Python 서버가 맡는다.
import type { Analysis, Calibration, Mode, Session, Track, VisionStatus } from "@/lib/vision/types";

const STORAGE_KEY = "psi.vision.apiUrl";
const DEFAULT_URL = process.env.NEXT_PUBLIC_VISION_API_URL ?? "http://localhost:8000";

export function apiBase(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) return saved.replace(/\/+$/, "");
  } catch {
    // 개인정보 보호 모드 등에서는 저장소를 쓸 수 없다.
  }
  return DEFAULT_URL.replace(/\/+$/, "");
}

export function saveApiBase(url: string | null) {
  try {
    if (url) window.localStorage.setItem(STORAGE_KEY, url.trim().replace(/\/+$/, ""));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 무시
  }
}

export function defaultApiBase() {
  return DEFAULT_URL;
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public hint: string | null = null) {
    super(message);
  }
}

async function parseError(response: Response): Promise<ApiError> {
  try {
    const body = await response.json();
    const detail = body.detail;
    if (detail && typeof detail === "object" && "code" in detail) return new ApiError(response.status, detail.code, detail.message, detail.hint ?? null);
    return new ApiError(response.status, "request_failed", typeof detail === "string" ? detail : `요청 실패 (${response.status})`);
  } catch {
    return new ApiError(response.status, "request_failed", `요청 실패 (${response.status})`);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBase()}${path}`, { cache: "no-store", ...init });
  } catch {
    throw new ApiError(0, "server_unreachable", "분석 서버에 연결할 수 없습니다.", "분석 서버가 실행 중인지, 서버 주소가 맞는지 확인해 주세요.");
  }
  if (!response.ok) throw await parseError(response);
  return response.json() as Promise<T>;
}

export const visionApi = {
  status: () => request<VisionStatus>("/api/vision/status"),
  sessions: (participant?: string | null) => request<{ sessions: Session[] }>(`/api/vision/sessions${participant ? `?participant=${encodeURIComponent(participant)}` : ""}`),
  session: (id: string) => request<Session>(`/api/vision/sessions/${encodeURIComponent(id)}`),
  analyze: (id: string, calibration: Calibration, mode?: Mode, repetitions?: number) =>
    request<Session>(`/api/vision/sessions/${encodeURIComponent(id)}/analyze`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ calibration, mode, repetitions }) }),
  retry: (id: string) => request<Session>(`/api/vision/sessions/${encodeURIComponent(id)}/retry`, { method: "POST" }),
  remove: (id: string) => request<{ deleted: string }>(`/api/vision/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }),
  analysis: (id: string) => request<Analysis>(`/api/vision/sessions/${encodeURIComponent(id)}/analysis`),
  track: (id: string) => request<Track>(`/api/vision/sessions/${encodeURIComponent(id)}/track`),
  videoUrl: (id: string) => `${apiBase()}/api/vision/sessions/${encodeURIComponent(id)}/video`,
  posterUrl: (id: string) => `${apiBase()}/api/vision/sessions/${encodeURIComponent(id)}/poster.jpg`,
  fileUrl: (id: string, name: "analysis" | "track") => `${apiBase()}/api/vision/sessions/${encodeURIComponent(id)}/${name}`,
};

export type UploadParams = { mode: Mode; participant?: string; repetitions?: number };

/** 영상 바이트를 그대로 보내고 진행률(0~1)을 알린다. fetch는 업로드 진행률을 주지 않아 XHR을 쓴다. */
export function uploadVideo(file: File, params: UploadParams, onProgress: (fraction: number) => void) {
  const xhr = new XMLHttpRequest();
  const query = new URLSearchParams({ filename: file.name || "recording.webm", mode: params.mode });
  if (params.participant) query.set("participant", params.participant);
  if (params.repetitions) query.set("repetitions", String(params.repetitions));
  const promise = new Promise<Session>((resolve, reject) => {
    xhr.open("POST", `${apiBase()}/api/vision/sessions?${query}`);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      let body: { detail?: { code?: string; message?: string; hint?: string } } & Partial<Session> = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // 본문 없음
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as Session);
      else reject(new ApiError(xhr.status, body.detail?.code ?? "upload_failed", body.detail?.message ?? `업로드 실패 (${xhr.status})`, body.detail?.hint ?? null));
    };
    xhr.onerror = () => reject(new ApiError(0, "server_unreachable", "업로드 중 분석 서버와 연결이 끊겼습니다.", "네트워크와 서버 상태를 확인한 뒤 다시 시도해 주세요."));
    xhr.onabort = () => reject(new ApiError(0, "aborted", "업로드를 취소했습니다."));
    xhr.send(file);
  });
  return { promise, abort: () => xhr.abort() };
}
