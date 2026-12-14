"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AccelPedalAnimation } from "@/components/AccelPedalAnimation";
import { ChevronIcon } from "@/components/Icons";
import { RealtimeThrottleChart } from "@/components/RealtimeThrottleChart";
import { PageHeader, Panel, PanelHeader, Stat } from "@/components/ui";
import {
  DEFAULT_CALIBRATION,
  SERIAL_BAUD_RATE,
  getWebSerial,
  parseRollLine,
  rollToThrottle,
  type PedalCalibration,
  type ThrottlePoint,
  type WebSerialPort,
} from "@/lib/pedal-serial";

type ConnectionStatus =
  | "checking"
  | "unsupported"
  | "needs_permission"
  | "connecting"
  | "connected"
  | "error";

const HISTORY_WINDOW_SEC = 15;
const HISTORY_KEEP_MS = (HISTORY_WINDOW_SEC + 2) * 1000;

export function PedalDeviceMonitor() {
  const [status, setStatus] = useState<ConnectionStatus>("checking");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [calibration, setCalibration] = useState<PedalCalibration>(DEFAULT_CALIBRATION);
  const [currentRoll, setCurrentRoll] = useState<number | null>(null);
  const [throttle, setThrottle] = useState<number>(0);
  const [pressed, setPressed] = useState<boolean>(false);
  const [lastLine, setLastLine] = useState<string>("");
  const [history, setHistory] = useState<ThrottlePoint[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [paused, setPaused] = useState<boolean>(false);
  const [summaryOpen, setSummaryOpen] = useState<boolean>(true);

  const portRef = useRef<WebSerialPort | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<string> | null>(null);
  const pipePromiseRef = useRef<Promise<void> | null>(null);
  const connectingRef = useRef<boolean>(false);
  const calibrationRef = useRef<PedalCalibration>(calibration);
  const pausedRef = useRef<boolean>(paused);

  calibrationRef.current = calibration;
  pausedRef.current = paused;

  const disconnectPort = useCallback(async () => {
    const reader = readerRef.current;
    readerRef.current = null;
    if (reader) {
      try {
        await reader.cancel();
      } catch {
        // 이미 닫힌 스트림 무시
      }
    }

    const pipePromise = pipePromiseRef.current;
    pipePromiseRef.current = null;
    if (pipePromise) {
      try {
        await pipePromise;
      } catch {
        // 취소로 인한 종료 무시
      }
    }

    const port = portRef.current;
    portRef.current = null;
    if (port) {
      try {
        await port.close();
      } catch {
        // 이미 닫힌 포트 무시
      }
    }
  }, []);

  const readLoop = useCallback(async (port: WebSerialPort) => {
    if (!port.readable) return;

    const decoder = new TextDecoderStream();
    const pipePromise = port.readable.pipeTo(decoder.writable as unknown as WritableStream<Uint8Array>);
    pipePromiseRef.current = pipePromise;

    const reader = decoder.readable.getReader();
    readerRef.current = reader;

    let buffer = "";

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;

        buffer += value;
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";

        const timestamp = Date.now();
        let latestRoll: number | null = null;
        let latestRaw = "";
        const newPoints: ThrottlePoint[] = [];

        for (const rawLine of lines) {
          const trimmed = rawLine.trim();
          if (!trimmed) continue;
          const roll = parseRollLine(trimmed);
          if (roll === null) continue;

          const reading = rollToThrottle(roll, calibrationRef.current);
          latestRoll = roll;
          latestRaw = trimmed;

          if (!pausedRef.current) {
            newPoints.push({
              timeMs: timestamp,
              roll,
              throttle: reading.throttle,
              pressed: reading.pressed,
            });
          }
        }

        if (latestRoll !== null) {
          const latestReading = rollToThrottle(latestRoll, calibrationRef.current);
          setCurrentRoll(latestRoll);
          setThrottle(latestReading.throttle);
          setPressed(latestReading.pressed);
          setLastLine(latestRaw);
          setNowMs(timestamp);

          if (newPoints.length > 0) {
            setHistory((prev) => {
              const cutoff = timestamp - HISTORY_KEEP_MS;
              const kept = prev.filter((point) => point.timeMs >= cutoff);
              return [...kept, ...newPoints];
            });
          }
        }
      }
    } catch (error) {
      // 사용자가 연결 해제한 경우가 아니면 오류 표시
      if (portRef.current === port) {
        setStatus("error");
        setErrorMessage(error instanceof Error ? error.message : "시리얼 읽기 중 오류가 발생했습니다.");
      }
    } finally {
      reader.releaseLock();
      if (readerRef.current === reader) {
        readerRef.current = null;
      }
    }
  }, []);

  const openAndStart = useCallback(
    async (port: WebSerialPort) => {
      if (connectingRef.current) return;
      connectingRef.current = true;
      setStatus("connecting");
      setErrorMessage(null);

      try {
        await disconnectPort();
        await port.open({ baudRate: SERIAL_BAUD_RATE });
        portRef.current = port;
        setStatus("connected");
        void readLoop(port);
      } catch (error) {
        setStatus("error");
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "시리얼 포트를 열지 못했습니다. 다른 터미널(screen 등)이 포트를 점유하고 있는지 확인하세요.",
        );
      } finally {
        connectingRef.current = false;
      }
    },
    [disconnectPort, readLoop],
  );

  // 페이지 로드 시 이미 허용된 포트가 있으면 자동 연결
  useEffect(() => {
    const serial = getWebSerial();
    if (!serial) {
      setStatus("unsupported");
      return;
    }

    let cancelled = false;

    const tryAutoConnect = async () => {
      try {
        const ports = await serial.getPorts();
        if (cancelled) return;
        if (ports.length > 0) {
          await openAndStart(ports[0]);
        } else {
          setStatus("needs_permission");
        }
      } catch (error) {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage(error instanceof Error ? error.message : "자동 연결 확인 중 오류가 발생했습니다.");
      }
    };

    void tryAutoConnect();

    const handleConnect = () => {
      if (!portRef.current) {
        void tryAutoConnect();
      }
    };

    const handleDisconnect = () => {
      void disconnectPort().then(() => {
        if (!cancelled) {
          setStatus("needs_permission");
        }
      });
    };

    serial.addEventListener("connect", handleConnect);
    serial.addEventListener("disconnect", handleDisconnect);

    return () => {
      cancelled = true;
      serial.removeEventListener("connect", handleConnect);
      serial.removeEventListener("disconnect", handleDisconnect);
      void disconnectPort();
    };
  }, [disconnectPort, openAndStart]);

  const handleRequestPort = async () => {
    const serial = getWebSerial();
    if (!serial) {
      setStatus("unsupported");
      return;
    }

    try {
      const port = await serial.requestPort();
      await openAndStart(port);
    } catch (error) {
      // 사용자가 포트 선택 창을 취소한 경우 무시
      if (error instanceof DOMException && error.name === "NotFoundError") {
        return;
      }
      setStatus("error");
      setErrorMessage(error instanceof Error ? error.message : "포트 선택 중 오류가 발생했습니다.");
    }
  };

  const handleDisconnect = async () => {
    await disconnectPort();
    setStatus("needs_permission");
  };

  const handleSetOffRoll = () => {
    if (currentRoll === null) return;
    setCalibration((prev) => ({ ...prev, offRoll: Number(currentRoll.toFixed(2)) }));
  };

  const handleSetFullRoll = () => {
    if (currentRoll === null) return;
    setCalibration((prev) => ({ ...prev, fullRoll: Number(currentRoll.toFixed(2)) }));
  };

  const handleResetCalibration = () => {
    setCalibration(DEFAULT_CALIBRATION);
  };

  const handleClearChart = () => {
    setHistory([]);
    setNowMs(Date.now());
  };

  const statusMeta: Record<ConnectionStatus, { label: string; dot: string; tone: string }> = {
    checking: { label: "연결 확인 중", dot: "bg-compare", tone: "bg-track text-muted" },
    unsupported: { label: "Web Serial 미지원", dot: "bg-alert", tone: "bg-alert/10 text-alert" },
    needs_permission: { label: "포트 선택 필요", dot: "bg-caution", tone: "bg-caution-soft text-caution" },
    connecting: { label: "시리얼 연결 중", dot: "bg-brand", tone: "bg-brand/12 text-brand" },
    connected: { label: "시리얼 연결됨", dot: "bg-good", tone: "bg-good-soft text-good" },
    error: { label: "연결 오류", dot: "bg-alert", tone: "bg-alert/10 text-alert" },
  };

  const badge = statusMeta[status];

  return (
    <div className="space-y-5" data-testid="pedal-device-monitor" data-connection-status={status}>
      <PageHeader
        title="실시간 액셀 페달 모니터"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${badge.tone}`}>
              <span className={`size-2 rounded-full ${badge.dot}`} />
              {badge.label}
            </span>
            {status === "connected" ? (
              <button
                type="button"
                onClick={handleDisconnect}
                className="rounded-lg border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-canvas"
              >
                연결 해제
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestPort}
                disabled={status === "unsupported" || status === "connecting"}
                className="rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                시리얼 연결
              </button>
            )}
          </div>
        }
      />

      {status === "unsupported" && (
        <div className="rounded-xl border border-alert/30 bg-alert/8 px-4 py-3 text-xs leading-relaxed text-alert">
          현재 브라우저는 Web Serial API를 지원하지 않습니다. Chrome 또는 Edge 브라우저에서 열어주세요.
        </div>
      )}

      {status === "needs_permission" && (
        <div className="rounded-xl border border-caution/30 bg-caution-soft px-4 py-3 text-xs leading-relaxed text-caution">
          최초 1회 우측 상단의 <b>시리얼 연결</b> 버튼으로 STM32 포트를 허용해 두면, 이후 페이지 로드 시 자동으로 연결됩니다.
        </div>
      )}

      {errorMessage && (
        <div className="rounded-xl border border-alert/30 bg-alert/8 px-4 py-3 text-xs leading-relaxed text-alert">
          {errorMessage}
        </div>
      )}

      {/* 핵심 실시간 수치 (접기/펼치기) */}
      <Panel>
        <button
          type="button"
          onClick={() => setSummaryOpen((prev) => !prev)}
          aria-expanded={summaryOpen}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <span className="text-sm font-bold text-ink">실시간 수치</span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
            {summaryOpen ? "접기" : "펼치기"}
            <ChevronIcon className={`size-4 transition-transform ${summaryOpen ? "rotate-90" : ""}`} />
          </span>
        </button>
        {summaryOpen && (
          <div className="mt-4 border-t border-line/70 pt-4">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Stat
                label="액셀 조작량"
                value={throttle.toFixed(1)}
                unit="%"
                note={pressed ? "조작 중" : "미조작 (0%)"}
                noteTone={pressed ? "good" : "muted"}
              />
              <Stat
                label="현재 Roll 각도"
                value={currentRoll === null ? "--" : currentRoll.toFixed(2)}
                unit={currentRoll === null ? undefined : "°"}
                note={`기준: ${calibration.offRoll}° ~ ${calibration.fullRoll}°`}
              />
              <Stat
                label="데드존"
                value={`±${calibration.deadzoneDeg.toFixed(1)}`}
                unit="°"
                note="오프/풀 미세 노이즈 보정"
              />
            </dl>
            {lastLine && (
              <p className="mt-3 border-t border-line/70 pt-2.5 font-mono text-[11px] text-muted">
                최근 수신: {lastLine}
              </p>
            )}
          </div>
        )}
      </Panel>

      {/* 애니메이션 + 시간축 그래프 */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Panel className="lg:col-span-5">
          <PanelHeader title="실시간 액셀 페달" />
          <AccelPedalAnimation throttle={throttle} pressed={pressed} roll={currentRoll} />

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line/70 pt-4">
            <button
              type="button"
              onClick={handleSetOffRoll}
              disabled={currentRoll === null}
              className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[11px] font-semibold text-ink transition hover:bg-track disabled:cursor-not-allowed disabled:opacity-45"
            >
              현재 각도를 오프(0%)로
            </button>
            <button
              type="button"
              onClick={handleSetFullRoll}
              disabled={currentRoll === null}
              className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[11px] font-semibold text-ink transition hover:bg-track disabled:cursor-not-allowed disabled:opacity-45"
            >
              현재 각도를 풀(100%)로
            </button>
            <button
              type="button"
              onClick={handleResetCalibration}
              className="rounded-lg border border-line bg-card px-2.5 py-1.5 text-[11px] font-semibold text-muted transition hover:text-ink"
            >
              기본값(-9° / -23°)
            </button>
          </div>
        </Panel>

        <Panel className="lg:col-span-7">
          <PanelHeader
            title="시간축 액셀 조작량"
            action={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPaused((prev) => !prev)}
                  className="rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-canvas"
                >
                  {paused ? "재개" : "일시정지"}
                </button>
                <button
                  type="button"
                  onClick={handleClearChart}
                  className="rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:text-ink"
                >
                  초기화
                </button>
              </div>
            }
          />
          <RealtimeThrottleChart points={history} windowSec={HISTORY_WINDOW_SEC} nowMs={nowMs} />
        </Panel>
      </div>
    </div>
  );
}
