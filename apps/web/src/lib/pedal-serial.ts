export type PedalCalibration = {
  offRoll: number;
  fullRoll: number;
  deadzoneDeg: number;
};

export type ThrottleReading = {
  throttle: number; // 0 ~ 100 (%)
  pressed: boolean;
};

export type ThrottlePoint = {
  timeMs: number;
  roll: number;
  throttle: number;
  pressed: boolean;
};

export const DEFAULT_CALIBRATION: PedalCalibration = {
  offRoll: -9.0,
  fullRoll: -23.0,
  deadzoneDeg: 0.3,
};

export const SERIAL_BAUD_RATE = 115200;

export interface WebSerialPort {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
}

interface WebSerialApi {
  getPorts(): Promise<WebSerialPort[]>;
  requestPort(options?: { filters?: Array<{ usbVendorId?: number; usbProductId?: number }> }): Promise<WebSerialPort>;
  addEventListener(type: "connect" | "disconnect", listener: (event: Event) => void): void;
  removeEventListener(type: "connect" | "disconnect", listener: (event: Event) => void): void;
}

export function getWebSerial(): WebSerialApi | null {
  if (typeof navigator === "undefined") return null;
  const serial = (navigator as Navigator & { serial?: WebSerialApi }).serial;
  return serial ?? null;
}

export function parseRollLine(line: string): number | null {
  const labeled = line.match(/roll\s*:\s*([+-]?\d+(?:\.\d+)?)/i);
  if (labeled) {
    const value = Number.parseFloat(labeled[1]);
    return Number.isFinite(value) ? value : null;
  }

  const bare = line.match(/^\s*([+-]?\d+(?:\.\d+)?)\s*$/);
  if (bare) {
    const value = Number.parseFloat(bare[1]);
    return Number.isFinite(value) ? value : null;
  }

  return null;
}

export function rollToThrottle(
  roll: number,
  calibration: PedalCalibration = DEFAULT_CALIBRATION,
): ThrottleReading {
  const span = calibration.offRoll - calibration.fullRoll;
  const absSpan = Math.abs(span);
  if (absSpan < 0.5) {
    return { throttle: 0, pressed: false };
  }

  // offRoll에서 fullRoll 방향으로 이동한 각도 (양수)
  const delta = (calibration.offRoll - roll) * Math.sign(span);
  const deadzone = Math.min(calibration.deadzoneDeg, absSpan * 0.25);

  if (delta <= deadzone) {
    return { throttle: 0, pressed: false };
  }

  const effectiveSpan = absSpan - deadzone * 2;
  const ratio = effectiveSpan > 0 ? (delta - deadzone) / effectiveSpan : 0;
  const clamped = Math.min(1, Math.max(0, ratio));
  const throttle = Math.round(clamped * 1000) / 10;

  return {
    throttle,
    pressed: throttle > 0,
  };
}
