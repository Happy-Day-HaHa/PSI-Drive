"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CameraRecorder } from "@/components/vision/CameraRecorder";
import { RegionCalibrator } from "@/components/vision/RegionCalibrator";
import { Card, CardTitle, FailureCard, Notice, ProgressCard, ServerGate, VisionShell, errorText, useSession } from "@/components/vision/VisionShell";
import { uploadVideo, visionApi } from "@/lib/vision/api";
import { fileSize, seconds } from "@/lib/vision/format";
import type { Calibration, Mode, VisionStatus } from "@/lib/vision/types";

type LocalCheck = { duration: number | null; width: number | null; height: number | null; playable: boolean; problems: string[]; notes: string[] };

const PARTICIPANT_KEY = "psi.vision.participant";

const GUIDE = [
  { title: "반드시 정차한 상태에서", body: "주차 브레이크를 걸고 기어를 P에 둔 뒤 촬영하세요. 주행 중 휴대폰 조작은 위험합니다." },
  { title: "휴대폰은 고정", body: "거치대나 테이프로 운전석 하단 옆·뒤쪽에 고정하고, 페달 조작을 방해하지 않게 두세요." },
  { title: "두 페달과 신발이 모두 보이게", body: "가속·브레이크 발판과 신발 전체가 한 화면에 들어오도록 가로로 찍으세요." },
  { title: "밝게, 짧게", body: "실내등이나 손전등으로 밝게 하고 10~60초 정도만 촬영하세요. 페달 블랙박스 영상도 업로드할 수 있습니다." },
];

function inspect(file: File, status: VisionStatus): Promise<LocalCheck> {
  const limits = status.limits;
  const extension = (file.name.split(".").pop() ?? "").toLowerCase();
  const problems: string[] = [];
  const notes: string[] = [];
  if (!limits.allowed_extensions.includes(extension) && !file.type.startsWith("video/")) problems.push(`지원하지 않는 형식입니다 (.${extension}). MP4, MOV, WebM 영상을 선택하세요.`);
  if (file.size > limits.max_upload_mb * 1024 * 1024) problems.push(`파일이 ${limits.max_upload_mb}MB를 넘습니다 (${fileSize(file.size)}).`);
  return new Promise((resolve) => {
    const element = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (check: Omit<LocalCheck, "problems" | "notes">) => {
      URL.revokeObjectURL(url);
      if (check.duration !== null) {
        if (check.duration < limits.min_duration_s) problems.push(`영상이 너무 짧습니다 (${check.duration.toFixed(1)}초). ${limits.min_duration_s}초 이상 촬영하세요.`);
        if (check.duration > limits.max_duration_s) problems.push(`영상이 너무 깁니다 (${Math.round(check.duration)}초). ${limits.max_duration_s}초 이내로 잘라 주세요.`);
      } else notes.push("브라우저에서 길이를 확인할 수 없어 서버에서 확인합니다.");
      if (check.width && check.height && Math.min(check.width, check.height) < limits.min_short_side_px) problems.push(`해상도가 너무 낮습니다 (${check.width}×${check.height}).`);
      if (check.width && check.height && check.height > check.width) notes.push("세로 영상입니다. 두 페달이 모두 보인다면 분석할 수 있지만 가로 촬영을 권장합니다.");
      if (!check.playable) notes.push("이 브라우저에서 미리보기를 재생할 수 없는 코덱입니다(예: HEVC). 서버에서 H.264로 변환해 분석을 시도합니다.");
      resolve({ ...check, problems, notes });
    };
    element.preload = "metadata";
    element.muted = true;
    element.onloadedmetadata = () => done({ duration: Number.isFinite(element.duration) ? element.duration : null, width: element.videoWidth || null, height: element.videoHeight || null, playable: true });
    element.onerror = () => done({ duration: null, width: null, height: null, playable: false });
    element.src = url;
  });
}

function CameraFlow({ status }: { status: VisionStatus }) {
  const router = useRouter();
  const params = useSearchParams();
  const [sessionId, setSessionId] = useState<string | null>(params.get("id"));
  const { session, error: sessionError, reload } = useSession(sessionId);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [check, setCheck] = useState<LocalCheck | null>(null);
  const [mode, setMode] = useState<Mode>("driving");
  const [repetitions, setRepetitions] = useState(status.default_repetitions);
  const [participant, setParticipant] = useState("");
  const [recording, setRecording] = useState(false);
  const [upload, setUpload] = useState<{ progress: number; abort: () => void } | null>(null);
  const [problem, setProblem] = useState<{ title: string; hint: string | null } | null>(null);
  const [starting, setStarting] = useState(false);
  const previewUrl = useRef<string | null>(null);

  useEffect(() => {
    try {
      setParticipant(window.localStorage.getItem(PARTICIPANT_KEY) ?? "");
    } catch {
      // 저장소를 쓸 수 없는 환경
    }
    return () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    };
  }, []);

  useEffect(() => {
    if (session?.mode) setMode(session.mode);
  }, [session?.mode]);

  const analysisRunning = session?.status === "queued" || session?.status === "analyzing";
  useEffect(() => {
    if (analysisRunning && session) router.replace(`/vision?id=${session.id}`);
  }, [analysisRunning, session, router]);

  const choose = async (next: File) => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    const url = URL.createObjectURL(next);
    previewUrl.current = url;
    setFile(next);
    setPreview(url);
    setProblem(null);
    setCheck(null);
    setCheck(await inspect(next, status));
  };

  const send = async () => {
    if (!file) return;
    setProblem(null);
    try {
      window.localStorage.setItem(PARTICIPANT_KEY, participant);
    } catch {
      // 무시
    }
    const job = uploadVideo(file, { mode, participant: participant || undefined, repetitions: mode === "experiment" ? repetitions : undefined }, (progress) => setUpload((current) => (current ? { ...current, progress } : current)));
    setUpload({ progress: 0, abort: job.abort });
    try {
      const created = await job.promise;
      setSessionId(created.id);
      router.replace(`/camera?id=${created.id}`);
    } catch (caught) {
      const info = errorText(caught);
      setProblem({ title: info.title, hint: info.hint });
    } finally {
      setUpload(null);
    }
  };

  const start = async (calibration: Calibration) => {
    if (!session) return;
    setStarting(true);
    setProblem(null);
    try {
      await visionApi.analyze(session.id, calibration, mode, mode === "experiment" ? repetitions : undefined);
      router.push(`/vision?id=${session.id}`);
    } catch (caught) {
      const info = errorText(caught);
      setProblem({ title: info.title, hint: info.hint });
      setStarting(false);
    }
  };

  const reset = () => {
    setSessionId(null);
    setFile(null);
    setPreview(null);
    setCheck(null);
    router.replace("/camera");
  };

  const protocol = status.protocols.alternate;

  // 업로드 이후: 서버 준비 → 영역 지정
  if (sessionId) {
    if (sessionError) {
      const info = errorText(sessionError);
      return (
        <>
          <Notice tone="error" title={info.title}>{info.hint}</Notice>
          <button type="button" onClick={reset} className="min-h-11 rounded-xl bg-white px-4 text-sm font-bold text-[#0b1424]">새 영상 올리기</button>
        </>
      );
    }
    if (!session) return <ProgressCard session={{ status: "preparing", stage: "validate", progress: 0 }} />;
    if (session.status === "failed") return <FailureCard session={session} onRetry={reload} />;
    if (session.status === "preparing" || session.status === "uploading") return <ProgressCard session={session} />;
    if (analysisRunning) return <ProgressCard session={session} />;
    return (
      <>
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold tracking-[.12em] text-green-300 uppercase">Step 3 · Calibrate</p>
              <h2 className="mt-1 text-base font-bold text-white">{session.original_filename}</h2>
              <p className="text-xs text-slate-400">
                {session.video_info?.width}×{session.video_info?.height} · {session.video_info?.fps}fps · {seconds(session.video_info?.duration_us ?? 0, 1)} · 원본 {session.original_deleted ? "삭제됨 (분석용 사본만 보관, 음성 제거)" : "보관 중"}
              </p>
            </div>
            <div className="flex gap-1 rounded-xl bg-black/30 p-1 text-xs font-bold">
              {(["driving", "experiment"] as const).map((item) => (
                <button key={item} type="button" onClick={() => setMode(item)} aria-pressed={mode === item} className={`rounded-lg px-3 py-2 ${mode === item ? "bg-white text-[#0b1424]" : "text-slate-300"}`}>
                  {item === "driving" ? "주행 영상 분석" : "실험 모드"}
                </button>
              ))}
            </div>
          </div>
          {session.warnings.map((warning) => <p key={warning.code} className="mt-2 text-xs text-amber-200">⚠ {warning.message}</p>)}
        </Card>
        {problem && <Notice tone="error" title={problem.title}>{problem.hint}</Notice>}
        <RegionCalibrator session={session} busy={starting} onSubmit={start} />
      </>
    );
  }

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[1.1fr_.9fr]">
        <Card>
          <CardTitle title="1. 영상 가져오기" description="휴대폰으로 찍은 운전석 하단 영상이나 페달 블랙박스 영상을 올립니다." />
          {recording ? (
            <CameraRecorder onCancel={() => setRecording(false)} onRecorded={(recorded) => { setRecording(false); void choose(recorded); }} />
          ) : preview ? (
            <div className="overflow-hidden rounded-xl bg-black">
              <video src={preview} controls muted playsInline className="aspect-video w-full object-contain" />
            </div>
          ) : (
            <label
              htmlFor="pedal-video"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const dropped = event.dataTransfer.files[0];
                if (dropped) void choose(dropped);
              }}
              className="grid aspect-video cursor-pointer place-items-center rounded-xl border-2 border-dashed border-white/15 text-center hover:bg-white/[.03]"
            >
              <span>
                <span className="mx-auto grid size-12 place-items-center rounded-full bg-white/10 text-2xl text-amber-300">＋</span>
                <b className="mt-3 block text-sm text-white">영상 선택 또는 끌어놓기</b>
                <span className="mt-1 block text-[11px] text-slate-400">MP4 · MOV · WebM · 최대 {status.limits.max_upload_mb}MB · {status.limits.max_duration_s}초 이내</span>
              </span>
            </label>
          )}
          <input id="pedal-video" type="file" accept="video/*" className="sr-only" onChange={(event) => { const next = event.target.files?.[0]; if (next) void choose(next); event.target.value = ""; }} />
          <input id="pedal-capture" type="file" accept="video/*" capture="environment" className="sr-only" onChange={(event) => { const next = event.target.files?.[0]; if (next) void choose(next); event.target.value = ""; }} />
          {!recording && (
            <div className="mt-3 flex flex-wrap gap-2">
              <label htmlFor="pedal-video" className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-white/15 px-4 text-sm font-bold text-white">{file ? "다른 영상 선택" : "파일 선택"}</label>
              <label htmlFor="pedal-capture" className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-white/15 px-4 text-sm font-bold text-white sm:hidden">휴대폰 카메라로 촬영</label>
              <button type="button" onClick={() => setRecording(true)} className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-bold text-white">브라우저에서 바로 촬영</button>
            </div>
          )}
          {file && (
            <dl className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div className="rounded-lg bg-white/[.04] p-2.5"><dt className="text-slate-400">파일</dt><dd className="mt-0.5 truncate font-bold text-white">{file.name}</dd></div>
              <div className="rounded-lg bg-white/[.04] p-2.5"><dt className="text-slate-400">용량</dt><dd className="mt-0.5 font-bold text-white">{fileSize(file.size)}</dd></div>
              <div className="rounded-lg bg-white/[.04] p-2.5"><dt className="text-slate-400">길이</dt><dd className="mt-0.5 font-bold text-white">{check?.duration ? `${check.duration.toFixed(1)}초` : check ? "서버 확인" : "확인 중"}</dd></div>
              <div className="rounded-lg bg-white/[.04] p-2.5"><dt className="text-slate-400">해상도</dt><dd className="mt-0.5 font-bold text-white">{check?.width ? `${check.width}×${check.height}` : check ? "서버 확인" : "확인 중"}</dd></div>
            </dl>
          )}
          {check?.problems.map((item) => <p key={item} className="mt-2 text-sm text-red-300">✕ {item}</p>)}
          {check?.notes.map((item) => <p key={item} className="mt-2 text-xs text-amber-200">⚠ {item}</p>)}
        </Card>

        <Card>
          <CardTitle title="촬영 가이드" />
          <ol className="space-y-3">
            {GUIDE.map((item, index) => (
              <li key={item.title} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-amber-400/15 text-[11px] font-black text-amber-300">{index + 1}</span>
                <span><b className="block text-sm text-white">{item.title}</b><span className="text-xs leading-relaxed text-slate-400">{item.body}</span></span>
              </li>
            ))}
          </ol>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
            <span className="rounded-lg bg-red-500/15 py-2 text-red-300">브레이크</span>
            <span className="rounded-lg bg-green-500/15 py-2 text-green-300">가속페달</span>
            <span className="rounded-lg bg-amber-400/15 py-2 text-amber-200">신발 전체</span>
          </div>
        </Card>
      </div>

      <Card>
        <CardTitle title="2. 분석 방식" description="모드는 영역 지정 단계에서도 바꿀 수 있습니다." />
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => setMode("driving")} aria-pressed={mode === "driving"} className={`rounded-xl border p-4 text-left ${mode === "driving" ? "border-amber-300/60 bg-amber-400/10" : "border-white/10"}`}>
            <b className="block text-sm text-white">주행 영상 분석 (페달 블랙박스)</b>
            <span className="mt-1 block text-xs leading-relaxed text-slate-400">실제 운전 중 발 움직임을 추적해 전환 시간·이동 경로·불필요한 동작을 재고 영상 기반 페달 조작 점수를 냅니다.</span>
          </button>
          <button type="button" onClick={() => setMode("experiment")} aria-pressed={mode === "experiment"} className={`rounded-xl border p-4 text-left ${mode === "experiment" ? "border-amber-300/60 bg-amber-400/10" : "border-white/10"}`}>
            <b className="block text-sm text-white">페달 조작 실험 모드 (정차 상태)</b>
            <span className="mt-1 block text-xs leading-relaxed text-slate-400">{protocol.instruction}</span>
          </button>
        </div>
        {mode === "experiment" && (
          <label className="mt-3 flex items-center gap-3 text-sm text-slate-300">
            반복 횟수
            <select value={repetitions} onChange={(event) => setRepetitions(Number(event.target.value))} className="min-h-10 rounded-lg border border-white/15 bg-[#0b1424] px-3 text-white">
              {[3, 4, 5, 6, 8, 10].map((value) => <option key={value} value={value}>{value}회 (가속→브레이크→가속)</option>)}
            </select>
          </label>
        )}
        <label className="mt-4 block text-sm text-slate-300">
          참여자 ID (가명, 선택)
          <input value={participant} onChange={(event) => setParticipant(event.target.value)} maxLength={40} placeholder="예: driver-01" className="mt-1 block min-h-11 w-full rounded-xl border border-white/15 bg-black/30 px-3 text-white sm:w-72" />
          <span className="mt-1 block text-[11px] text-slate-500">반복 실험 비교와 개인별 변화 그래프에 쓰입니다. 실명은 입력하지 마세요.</span>
        </label>
      </Card>

      {problem && <Notice tone="error" title={problem.title}>{problem.hint}</Notice>}

      <Card>
        {upload ? (
          <div>
            <div className="flex items-center justify-between"><p className="text-sm font-bold text-white">업로드 중</p><p className="text-2xl font-black text-amber-300 tabular-nums">{Math.round(upload.progress * 100)}%</p></div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-300 transition-[width]" style={{ width: `${upload.progress * 100}%` }} /></div>
            <button type="button" onClick={upload.abort} className="mt-3 min-h-10 rounded-lg border border-white/15 px-3 text-xs font-bold text-slate-300">업로드 취소</button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-relaxed text-slate-400">
              업로드한 영상은 분석 서버에서 음성과 위치 정보를 지운 사본으로만 보관하고, {Math.round(status.retention_hours / 24)}일 뒤 자동 삭제됩니다. 분석 화면에서 언제든 직접 삭제할 수 있습니다.
            </p>
            <button type="button" disabled={!file || !check || check.problems.length > 0} onClick={send} className="min-h-12 rounded-xl bg-amber-400 px-6 text-sm font-extrabold text-[#1c1300] disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-slate-500">
              업로드하고 영역 지정하기
            </button>
          </div>
        )}
      </Card>
    </>
  );
}

export function CameraPage() {
  const params = useSearchParams();
  return (
    <VisionShell active="camera" sessionId={params.get("id")} title="PSI Camera" description="운전석 하단(페달) 영상을 올리고 페달 영역과 발을 지정하면, AI가 프레임마다 발을 추적해 페달 전환을 계산합니다.">
      <ServerGate>{(status) => <CameraFlow status={status} />}</ServerGate>
    </VisionShell>
  );
}
