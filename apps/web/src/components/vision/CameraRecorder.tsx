"use client";

import { useEffect, useRef, useState } from "react";

/** 브라우저 카메라로 바로 녹화한다 (HTTPS 또는 localhost, MediaRecorder 지원 브라우저). */
export function CameraRecorder({ onRecorded, onCancel }: { onRecorded: (file: File) => void; onCancel: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const [state, setState] = useState<"starting" | "live" | "recording" | "unsupported" | "denied">("starting");
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setState("unsupported");
      return;
    }
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setState("live");
      })
      .catch(() => setState("denied"));
    return () => {
      cancelled = true;
      recorderRef.current?.state === "recording" && recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (state !== "recording") return;
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed((Date.now() - started) / 1000), 200);
    return () => window.clearInterval(timer);
  }, [state]);

  const start = () => {
    if (!streamRef.current) return;
    const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? "";
    const recorder = new MediaRecorder(streamRef.current, type ? { mimeType: type, videoBitsPerSecond: 6_000_000 } : undefined);
    chunks.current = [];
    recorder.ondataavailable = (event) => event.data.size && chunks.current.push(event.data);
    recorder.onstop = () => {
      const mime = recorder.mimeType || "video/webm";
      const extension = mime.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(chunks.current, { type: mime.split(";")[0] });
      streamRef.current?.getTracks().forEach((track) => track.stop());
      onRecorded(new File([blob], `pedal-${new Date().toISOString().replace(/[:.]/g, "-")}.${extension}`, { type: blob.type }));
    };
    recorder.start(500);
    recorderRef.current = recorder;
    setElapsed(0);
    setState("recording");
  };

  if (state === "unsupported" || state === "denied") {
    return (
      <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-100">
        <p className="font-bold">{state === "denied" ? "카메라 권한이 없거나 카메라를 찾을 수 없습니다." : "이 브라우저는 바로 촬영을 지원하지 않습니다."}</p>
        <p className="mt-1 text-xs opacity-90">휴대폰 기본 카메라 앱으로 촬영한 뒤 파일을 선택해 주세요. (카메라 사용은 HTTPS 또는 localhost에서만 가능합니다)</p>
        <button type="button" onClick={onCancel} className="mt-3 min-h-10 rounded-lg bg-white px-3 text-xs font-bold text-[#0b1424]">돌아가기</button>
      </div>
    );
  }

  return (
    <div>
      <div className="relative overflow-hidden rounded-xl bg-black">
        <video ref={videoRef} autoPlay muted playsInline className="aspect-video w-full object-contain" />
        {state === "recording" && <span className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white"><span className="size-2 animate-pulse rounded-full bg-white motion-reduce:animate-none" />REC {elapsed.toFixed(1)}초</span>}
        {state === "starting" && <p className="absolute inset-0 grid place-items-center text-sm text-slate-300">카메라를 여는 중…</p>}
      </div>
      <p className="mt-2 text-xs text-amber-200">정차 상태에서만 촬영하세요. 휴대폰을 고정한 뒤 녹화를 시작하고, 두 페달과 신발이 모두 보이는지 확인하세요.</p>
      <div className="mt-3 flex gap-2">
        {state === "recording" ? (
          <button type="button" onClick={() => recorderRef.current?.stop()} className="min-h-11 rounded-xl bg-red-600 px-5 text-sm font-bold text-white">녹화 종료</button>
        ) : (
          <button type="button" disabled={state !== "live"} onClick={start} className="min-h-11 rounded-xl bg-amber-400 px-5 text-sm font-bold text-[#1c1300] disabled:opacity-50">녹화 시작</button>
        )}
        <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-bold text-slate-300">취소</button>
      </div>
    </div>
  );
}
