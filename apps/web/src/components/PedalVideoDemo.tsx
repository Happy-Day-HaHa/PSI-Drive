"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { parsePedalAnalysis, pedalSegments, sampleAt, type PedalAnalysis, type PedalLabel, type PedalResult } from "@/lib/pedal-demo";

const labels = ["accelerator", "brake", "none", null] as const;
function appearance(label: PedalLabel) {
  switch (label) {
    case "accelerator": return { text: "액셀", color: "#246ce2", className: "bg-[#eaf2ff] text-brand" };
    case "brake": return { text: "브레이크", color: "#e24054", className: "bg-[#fff0f2] text-alert" };
    case "none": return { text: "무조작", color: "#718096", className: "bg-[#edf0f4] text-muted" };
    case null: return { text: "판정 불가", color: "#bd7209", className: "bg-caution-soft text-caution" };
  }
}
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)}초`;
type UploadState = { status: "idle" } | { status: "analyzing" } | { status: "error"; message: string } | { status: "ready"; analysis: PedalAnalysis };
const API_ORIGIN = (process.env.NEXT_PUBLIC_PEDAL_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

export function PedalVideoDemo() {
  const [file, setFile] = useState<File | null>(null);
  const [sampleStatus, setSampleStatus] = useState<"loading" | "ready" | "error" | "manual">("loading");
  const [upload, setUpload] = useState<UploadState>({ status: "idle" });
  const active = useRef<AbortController | null>(null);
  const sampleLoad = useRef<AbortController | null>(null);
  const request = useRef(0);
  useEffect(() => () => { request.current += 1; active.current?.abort(); }, []);

  useEffect(() => {
    const controller = new AbortController();
    sampleLoad.current = controller;

    async function loadSample() {
      try {
        const response = await fetch("/pedal-demo/pedal.mp4", { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const video = await response.blob();
        if (!video.size) throw new Error("Empty sample");
        if (controller.signal.aborted) return;
        setFile(new File([video], "pedal.mp4", { type: "video/mp4" }));
        setSampleStatus("ready");
      } catch {
        if (!controller.signal.aborted) setSampleStatus("error");
      }
    }

    void loadSample();
    return () => controller.abort();
  }, []);

  const choose = (next: File) => {
    sampleLoad.current?.abort();
    setSampleStatus("manual");
    request.current += 1;
    active.current?.abort();
    active.current = null;
    setFile(next);
    setUpload({ status: "idle" });
  };
  const start = async () => {
    if (!file || active.current) return;
    const token = ++request.current;
    const controller = new AbortController();
    active.current = controller;
    setUpload({ status: "analyzing" });
    if (file.size === 0 || file.size > 50 * 1024 * 1024) {
      active.current = null;
      setUpload({ status: "error", message: "비어 있지 않은 50 MiB 이하 영상을 선택해 주세요." });
      return;
    }
    const deadline = window.setTimeout(() => controller.abort(), 75000);
    try {
      const body = new FormData();
      body.append("video", file);
      const response = await fetch(`${API_ORIGIN}/v1/pedal-analyses`, { method: "POST", body, signal: controller.signal });
      const value: unknown = await response.json();
      if (request.current !== token) return;
      if (!response.ok) {
        const detail = typeof value === "object" && value !== null && "detail" in value ? value.detail : null;
        throw new Error(typeof detail === "string" ? detail : `분석 요청 오류 (HTTP ${response.status})`);
      }
      const analysis = parsePedalAnalysis(value);
      setUpload({ status: "ready", analysis });
    } catch (error) {
      if (request.current === token) setUpload({ status: "error", message: controller.signal.aborted
        ? "응답 대기 시간을 초과했습니다. 로컬 API를 확인한 뒤 다시 시도해 주세요."
        : error instanceof TypeError ? "로컬 API에 연결하지 못했습니다. 127.0.0.1:8000 서버 실행과 API 주소를 확인한 뒤 다시 시도해 주세요."
        : error instanceof Error ? error.message : "분석 요청에 실패했습니다. 다시 시도해 주세요." });
    } finally {
      window.clearTimeout(deadline);
      if (request.current === token) active.current = null;
    }
  };
  return <div className="space-y-5">
    <section className="space-y-4 rounded-[28px] border border-line bg-white p-5 sm:p-7">
      <header><p className="text-xs font-extrabold text-brand">로컬 기능 시연 · 업로드 실제 분석</p><h1 className="mt-2 text-2xl font-black">페달 영상 시연</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">선정 교육 샘플 전용 설정입니다. 960×540 · 25fps CFR · MP4 · 최대 50 MiB. 선택한 영상의 픽셀을 매번 새로 분석합니다.</p></header>
      <p role={sampleStatus === "error" ? "alert" : "status"} className="break-all text-sm text-muted">
        {sampleStatus === "loading" && "기본 시연 영상을 불러오는 중…"}
        {sampleStatus === "error" && "기본 시연 영상을 불러오지 못했습니다. MP4 파일을 직접 선택해 주세요."}
        {sampleStatus === "ready" && "기본 시연 영상 준비 완료 (pedal.mp4)"}
        {sampleStatus === "manual" && file && `선택한 파일: ${file.name}`}
      </p>
      <label htmlFor="pedal-upload" className="block text-sm font-bold">다른 페달 영상 선택</label>
      <input id="pedal-upload" type="file" accept="video/mp4,.mp4" className="block w-full text-sm" onChange={(event) => { const next = event.target.files?.[0]; if (next) choose(next); event.target.value = ""; }} />
      <button onClick={() => void start()} disabled={!file || upload.status === "analyzing"} className="rounded-xl bg-brand px-5 py-3 text-sm font-extrabold text-white disabled:opacity-40">{upload.status === "analyzing" ? "업로드·분석 중…" : upload.status === "error" ? "다시 분석" : "분석 시작"}</button>
      {upload.status === "analyzing" && <p role="status" className="text-sm text-muted">영상을 업로드하고 실제 분석이 끝나기를 기다리고 있습니다.</p>}
      {upload.status === "error" && <p role="alert" className="rounded-xl bg-[#fff0f2] p-4 text-sm text-alert">{upload.message}</p>}
    </section>
    {upload.status === "ready" && <>
      <section className="space-y-1 rounded-2xl border border-line bg-white p-4 text-xs text-muted">
        <h2 className="text-base font-extrabold text-brand">업로드 영상 분석 결과</h2>
        <p className="break-all">요청 ID: {upload.analysis.analysis_id}</p>
        <p className="break-all">입력 SHA-256: {upload.analysis.source_sha256}</p>
        <p>실제 분석 표본: {upload.analysis.result.samples.length}개</p>
      </section>
      <PedalResultPlayer key={upload.analysis.analysis_id} result={upload.analysis.result} />
    </>}
  </div>;
}

function PedalResultPlayer({ result }: { result: PedalResult }) {
  const [attempt, setAttempt] = useState(0);
  const [media, setMedia] = useState<"loading" | "ready" | "error">("loading");
  const [mediaError, setMediaError] = useState("");
  const [playError, setPlayError] = useState("");
  const [timeMs, setTimeMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const segments = useMemo(() => pedalSegments(result), [result]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !result) return;
    let frame: number | undefined;
    let failed = false;
    const sync = () => setTimeMs(Math.max(0, Math.min(result.duration_ms, video.currentTime * 1000)));
    const cancel = () => { if (frame !== undefined) cancelAnimationFrame(frame); frame = undefined; };
    const tick = () => {
      sync();
      if (!video.paused && !video.ended && !failed) frame = requestAnimationFrame(tick);
    };
    const play = () => { setPlaying(true); setPlayError(""); cancel(); tick(); };
    const stop = () => { setPlaying(false); cancel(); sync(); };
    const fail = (message: string) => {
      failed = true;
      video.pause();
      cancel();
      setPlaying(false);
      setMediaError(message);
      setMedia("error");
    };
    const metadata = () => {
      if (!Number.isFinite(video.duration) || Math.abs(video.duration * 1000 - result.duration_ms) > 100) {
        fail("영상 시간축 오류: 영상 길이와 결과의 duration_ms가 일치하지 않습니다.");
      }
      sync();
    };
    const ready = () => { if (!failed) { setMedia("ready"); sync(); } };
    const error = () => {
      const code = video.error?.code;
      fail(code === 3 ? "영상 디코딩 오류: 브라우저에서 영상 데이터를 해독하지 못했습니다." :
        code === 2 ? "영상 네트워크 오류: 영상 로드가 중단되었습니다." :
        "영상 로드 오류: 파일 누락 또는 지원하지 않는 영상 형식입니다.");
    };
    const listeners: [string, () => void][] = [
      ["loadedmetadata", metadata], ["loadeddata", ready], ["error", error],
      ["play", play], ["pause", stop], ["ended", stop],
      ["timeupdate", sync], ["seeking", sync], ["seeked", sync],
    ];
    listeners.forEach(([event, handler]) => video.addEventListener(event, handler));
    // Catch cached media events that may have occurred before this effect.
    if (video.error) error();
    else {
      if (video.readyState >= 1) metadata();
      if (video.readyState >= 2) ready();
    }
    return () => { cancel(); listeners.forEach(([event, handler]) => video.removeEventListener(event, handler)); video.pause(); };
  }, [result, attempt]);

  const seek = (ms: number) => {
    const video = videoRef.current;
    if (!video || !result || media !== "ready") return;
    video.currentTime = Math.max(0, Math.min(result.duration_ms, ms)) / 1000;
    setTimeMs(Math.max(0, Math.min(result.duration_ms, video.currentTime * 1000)));
  };
  const play = async (restart = false) => {
    const video = videoRef.current;
    if (!video) return;
    if (restart || video.ended) seek(0);
    try { await video.play(); setPlayError(""); }
    catch { setPlayError("재생을 시작하지 못했습니다. 재생 버튼을 다시 눌러 주세요."); }
  };
  const retry = () => {
    setMedia("loading"); setMediaError("");
    setPlayError(""); setTimeMs(0); setPlaying(false); setAttempt((value) => value + 1);
  };
  const current = result && media === "ready" ? appearance(sampleAt(result, timeMs).label) : null;
  const buttonClass = "rounded-xl border border-line px-4 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <section aria-labelledby="pedal-demo-title" className="space-y-5 rounded-[28px] border border-line bg-white p-5 shadow-[0_12px_34px_rgba(15,31,54,.06)] sm:p-7">
      <header>
        <p className="text-xs font-extrabold text-brand">업로드 영상 · 실제 분석 결과</p>
        <h1 id="pedal-demo-title" className="mt-2 text-2xl font-black">영상과 판정 재생</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">편집 교육 영상에서 추정한 영상상 조작 자세를 영상 시각에 맞춰 보여 줍니다.</p>
      </header>

      {result && <>
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(220px,1fr)]">
          <div className="overflow-hidden rounded-2xl bg-navy">
            <video ref={videoRef} key={attempt} src={`${API_ORIGIN}${result.video}`} controls={media === "ready"} muted playsInline preload="auto" aria-label="페달 시연 영상" className="aspect-video w-full object-contain" />
          </div>
          <div className="space-y-3">
            <p className="text-xs font-bold text-muted">현재 영상상 조작 자세 추정</p>
            {current ? <p data-testid="pedal-status" className={`rounded-2xl p-5 text-3xl font-black ${current.className}`}>{current.text}</p> :
              <p className="rounded-2xl bg-canvas p-5 text-lg font-bold">{media === "error" ? "시연 준비 안 됨" : "영상 로딩 중…"}</p>}
            <p data-testid="pedal-time" className="text-sm font-bold text-muted tabular-nums">{seconds(timeMs)} / {seconds(result.duration_ms)}</p>
            <p className="text-xs leading-relaxed text-muted">판정 불가는 영상만으로 자세를 구별하지 못한 구간입니다. 실제 페달 힘을 측정한 결과가 아닙니다.</p>
          </div>
        </div>
        {media === "loading" && <p role="status" className="text-sm text-muted">영상 로딩 중… 아직 판정을 표시하지 않습니다.</p>}
        {media === "error" && <div role="alert" className="rounded-xl bg-[#fff0f2] p-4 text-sm text-alert"><p>{mediaError}</p><button onClick={retry} className={`${buttonClass} mt-3`}>다시 불러오기</button></div>}
        {playError && <p role="alert" className="text-sm text-alert">{playError}</p>}
        <div className="flex flex-wrap gap-2">
          <button disabled={media !== "ready"} onClick={() => playing ? videoRef.current?.pause() : void play()} className={`${buttonClass} bg-brand text-white`}>{playing ? "일시정지" : "재생"}</button>
          <button disabled={media !== "ready"} onClick={() => seek((videoRef.current?.currentTime ?? 0) * 1000 - 2000)} className={buttonClass}>2초 되감기</button>
          <button disabled={media !== "ready"} onClick={() => seek(0)} className={buttonClass}>처음으로</button>
          <button disabled={media !== "ready"} onClick={() => void play(true)} className={buttonClass}>처음부터 재생</button>
        </div>

        {media === "ready" && <div>
          <div className="mb-3 flex flex-wrap justify-between gap-2 text-xs font-bold"><span>판정 타임라인</span><span className="text-muted">클릭해 이동 · 방향키로 0.04초 이동</span></div>
          <div role="slider" aria-label="페달 판정 타임라인" aria-valuemin={0} aria-valuemax={result.duration_ms} aria-valuenow={Math.round(timeMs)} aria-valuetext={`${seconds(timeMs)}, ${current?.text}`} tabIndex={0}
            className="relative h-10 cursor-pointer rounded-lg border border-line"
            onClick={(event) => { const rect = event.currentTarget.getBoundingClientRect(); seek((event.clientX - rect.left) / rect.width * result.duration_ms); }}
            onKeyDown={(event) => {
              const time = (videoRef.current?.currentTime ?? 0) * 1000;
              const next = event.key === "Home" ? 0 : event.key === "End" ? result.duration_ms : event.key === "ArrowLeft" ? time - 40 : event.key === "ArrowRight" ? time + 40 : null;
              if (next !== null) { event.preventDefault(); seek(next); }
            }}>
            <div aria-hidden="true" className="absolute inset-0 flex overflow-hidden rounded-lg">{segments.map((segment) => <span key={segment.start} title={`${seconds(segment.start)}–${seconds(segment.end)} ${appearance(segment.label).text}`} style={{ width: `${(segment.end - segment.start) / result.duration_ms * 100}%`, backgroundColor: appearance(segment.label).color, flexShrink: 0 }} />)}</div>
            <span aria-hidden="true" className="pointer-events-none absolute top-[-4px] bottom-[-4px] w-0.5 bg-navy ring-2 ring-white" style={{ left: `clamp(0px, ${timeMs / result.duration_ms * 100}%, calc(100% - 2px))` }} />
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted tabular-nums"><span>0.00초</span><span>{seconds(result.duration_ms)}</span></div>
        </div>}
      </>}

      <ul aria-label="판정 색상 범례" className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-bold">{labels.map((label) => { const item = appearance(label); return <li key={label ?? "unknown"} className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded" style={{ backgroundColor: item.color }} />{item.text}</li>; })}</ul>
      <footer className="space-y-2 border-t border-line pt-4 text-xs leading-relaxed text-muted">
        <p>출처: <a className="underline" href="https://www.youtube.com/watch?v=vD_2LFD2SUM" target="_blank" rel="noreferrer">Drive — Accelerator &amp; brake pedals (automatic)</a> · NZTA / ACC.</p>
        <p>풋웰 세 샷을 이은 편집 교육 영상입니다. 로컬 검토용이며, 수정 영상의 외부 시연·공개 재배포 허가는 확인되지 않았습니다.</p>
        {result && <details><summary className="cursor-pointer font-bold">분석 방법</summary><p className="mt-2 break-words">{result.method}</p></details>}
      </footer>
    </section>
  );
}
