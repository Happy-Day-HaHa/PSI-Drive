export const SESSION_VIDEO_URLS = {
  front: "/sessions/finevu-3ch/front.mp4",
  rear: "/sessions/finevu-3ch/rear.mp4",
  pedal: "/sessions/finevu-3ch/pedal.mp4",
} as const;

export const SESSION_CSV_URL = "/sessions/finevu-3ch/pedal_sensor_60fps.csv";
export const LOG_DT_MS = 1000 / 60;

export type PedalLogSample = {
  sampleIdx: number;
  timestampMs: number;
  throttlePct: number;
  brakePct: number;
  speedKmh: number;
};

export type HistogramBin = {
  label: string;
  value: number;
};

export type PedalEventCode =
  | "PEDAL_OVERLAP"
  | "HARD_BRAKE"
  | "HARD_ACCEL"
  | "BRAKE_HOLD"
  | "ACCEL_TO_BRAKE"
  | "BRAKE_TO_ACCEL"
  | "THROTTLE_DROP"
  | "COASTING";

export type PedalEventRule = {
  code: PedalEventCode;
  title: string;
  kind: "brake" | "transition" | "throttle" | "caution";
  criterion: string;
  template: string;
};

export const PEDAL_EVENT_POOL: Record<PedalEventCode, PedalEventRule> = {
  PEDAL_OVERLAP: {
    code: "PEDAL_OVERLAP",
    title: "양 페달 동시 입력",
    kind: "caution",
    criterion: "가속 ≥ 2% 이면서 브레이크 ≥ 2% 상태가 50ms 이상 지속",
    template: "동시 입력 {durationMs}ms · 가속 {peakThrottle}% / 브레이크 {peakBrake}%",
  },
  HARD_BRAKE: {
    code: "HARD_BRAKE",
    title: "급제동",
    kind: "brake",
    criterion: "브레이크 최대 ≥ 60% 또는 200ms 내 30%p 이상 상승",
    template: "브레이크 최대 {peakBrake}% · 도달 {riseMs}ms",
  },
  HARD_ACCEL: {
    code: "HARD_ACCEL",
    title: "급가속",
    kind: "throttle",
    criterion: "가속 최대 ≥ 70% 또는 200ms 내 30%p 이상 상승",
    template: "가속 최대 {peakThrottle}% · 도달 {riseMs}ms",
  },
  BRAKE_HOLD: {
    code: "BRAKE_HOLD",
    title: "제동 유지",
    kind: "brake",
    criterion: "브레이크 ≥ 30% 상태가 1,000ms 이상 지속 (급제동 제외)",
    template: "브레이크 최대 {peakBrake}% · 유지 {durationSec}초",
  },
  ACCEL_TO_BRAKE: {
    code: "ACCEL_TO_BRAKE",
    title: "가속 → 브레이크 전환",
    kind: "caution",
    criterion: "가속 해제(< 2%) 후 1,000ms 이내 브레이크 입력(≥ 2%) 시작",
    template: "전환 {transitionMs}ms · 브레이크 최대 {peakBrake}%",
  },
  BRAKE_TO_ACCEL: {
    code: "BRAKE_TO_ACCEL",
    title: "브레이크 → 가속 전환",
    kind: "transition",
    criterion: "제동 구간(최대 ≥ 20% 또는 지속 ≥ 500ms) 종료 후 1,000ms 이내 가속 시작",
    template: "전환 {transitionMs}ms · 가속 최대 {peakThrottle}%",
  },
  THROTTLE_DROP: {
    code: "THROTTLE_DROP",
    title: "가속 완화",
    kind: "throttle",
    criterion: "가속 유지 중 직전 최대치 대비 15%p 이상 감소 후 10%p 이상 회복",
    template: "가속 {fromPct}% → {minPct}% · {durationSec}초",
  },
  COASTING: {
    code: "COASTING",
    title: "타력 주행",
    kind: "transition",
    criterion: "가속 해제 후 브레이크 입력 없이 두 페달 모두 < 2% 상태가 500ms 이상 지속",
    template: "페달 해제 {durationSec}초",
  },
};

export type SegmentDeduction = {
  domain: "페달 오조작 방지" | "급가속/급감속" | "페달 전환 반응";
  points: number;
  reason: string;
};

export type DriveSegment = {
  id: string;
  key: string;
  code: PedalEventCode;
  ms: number;
  endMs: number;
  title: string;
  summary: string;
  kind: "brake" | "transition" | "throttle" | "caution";
  transitionMs?: number;
  peakThrottlePct?: number;
  peakBrakePct?: number;
  deduction?: SegmentDeduction;
};

export type DomainScore = {
  key: "misoperation" | "harsh" | "reaction";
  label: string;
  shortLabel: string;
  score: number;
  weight: number;
  color: string;
  soft: string;
  description: string;
  rules: string[];
};

export type DriveRecord = {
  id: string;
  dateLabel: string;
  timeLabel: string;
  routeLabel: string;
  distanceKm: number;
  durationLabel: string;
  score: number;
  avgTransitionMs: number;
  overlapCount: number;
  maxThrottlePct: number;
  maxBrakePct: number;
  isLiveSession: boolean;
  channels: readonly ("전방" | "후방" | "페달")[];
  sampleRateHz: number;
  segments: DriveSegment[];
};

export type ParsedFinevuLog = {
  samples: PedalLogSample[];
  throttleSeries: number[];
  brakeSeries: number[];
  speedSeries: number[];
  dtMs: number;
  durationMs: number;
  sampleRateHz: number;
};

export type AnalyzedFinevuSession = {
  drive: DriveRecord;
  log: ParsedFinevuLog;
  usage: {
    accel: number;
    brake: number;
    coast: number;
    overlap: number;
  };
  metrics: {
    avgTransitionMs: number;
    transitionCount: number;
    brakeTransitionCount: number;
    overlapCount: number;
    overlapMs: number;
    maxThrottlePct: number;
    maxBrakePct: number;
    avgSpeedKmh: number;
    maxSpeedKmh: number;
  };
  throttleHistogram: HistogramBin[];
  brakeHistogram: HistogramBin[];
  transitionHistogram: HistogramBin[];
  transitionDurationsMs: number[];
  bands: { from: number; to: number; color: string }[];
  domainScores: DomainScore[];
};

export const DRIVER_ACCOUNT = {
  name: "김민수",
  email: "minsu.kim@psidrive.kr",
  vehicleModel: "아반떼 CN7",
  plate: "서울 34가 5120",
  deviceId: "PSI-KIT-0142",
  firmware: "v2.4.1",
};

export const PENDING_DRIVE_INFO = {
  id: "DRV-20261107-2035",
  dateLabel: "11월 7일 (토)",
  timeLabel: "20:35",
  routeLabel: "포은대로512번길 → 죽전역 방면",
  durationLabel: "20초",
  distanceKm: 0.21,
  csvName: "pedal_sensor_60fps.csv",
};

export const BASELINE_SUMMARY = {
  drives: 12,
  distanceKm: 184.2,
  overallScore: 89,
  avgTransitionMs: 292,
  overlapCount: 0,
  overlapMs: 0,
  usage: { accel: 58, brake: 21, coast: 21, overlap: 0 },
  throttleHistogram: [
    { label: "0–10", value: 18 },
    { label: "10–25", value: 39 },
    { label: "25–40", value: 31 },
    { label: "40–60", value: 10 },
    { label: "60+", value: 2 },
  ] satisfies HistogramBin[],
  brakeHistogram: [
    { label: "0–20", value: 14 },
    { label: "20–40", value: 19 },
    { label: "40–60", value: 11 },
    { label: "60–80", value: 3 },
    { label: "80+", value: 0 },
  ] satisfies HistogramBin[],
  transitionHistogram: [
    { label: "<200", value: 5 },
    { label: "200–300", value: 16 },
    { label: "300–400", value: 9 },
    { label: "400+", value: 2 },
  ] satisfies HistogramBin[],
  weeklyTrendLabels: ["10.17", "10.24", "10.31", "11.06"],
  weeklyTrendScores: [85, 86, 88, 89],
  domains: [
    {
      key: "misoperation",
      label: "페달 오조작 방지",
      shortLabel: "오조작 방지",
      score: 100,
      weight: 0.4,
      color: "#7C3AED",
      soft: "#F4F0FF",
      description: "양 페달 동시 입력 발생 시 감점",
      rules: [
        "양 페달 동시 입력 (50ms 이상): -25점 / 회",
        "동시 입력 300ms 초과 지속 시 추가 -10점",
      ],
    },
    {
      key: "harsh",
      label: "급가속/급감속",
      shortLabel: "급가속/급감속",
      score: 80,
      weight: 0.35,
      color: "#E24054",
      soft: "#FFF1F3",
      description: "급가속 또는 급감속 기준 초과 시 감점",
      rules: [
        "급가속 (최대 70% 이상 또는 0.2초 내 30%p 상승): -10점 / 회",
        "급감속 (최대 60% 이상 또는 0.2초 내 30%p 상승): -10점 / 회",
      ],
    },
    {
      key: "reaction",
      label: "페달 전환 반응",
      shortLabel: "전환 반응",
      score: 82,
      weight: 0.25,
      color: "#246CE2",
      soft: "#EEF5FF",
      description: "급감속 구간 직전의 가속 → 브레이크 전환 지연 시 감점",
      rules: [
        "급감속 직전 전환 250ms 이하: 감점 없음",
        "250ms 초과 시 50ms당 -5점 (1건 최대 -30점, 급감속 없으면 감점 없음)",
      ],
    },
  ] satisfies DomainScore[],
};

export const PRIOR_DRIVES: DriveRecord[] = [
  {
    id: "DRV-20261106-1840",
    dateLabel: "11월 6일 (금)",
    timeLabel: "18:40",
    routeLabel: "죽전로 → 수지구청 사거리",
    distanceKm: 14.8,
    durationLabel: "28분",
    score: 95,
    avgTransitionMs: 280,
    overlapCount: 0,
    maxThrottlePct: 48,
    maxBrakePct: 62,
    isLiveSession: false,
    channels: ["전방", "후방", "페달"],
    sampleRateHz: 60,
    segments: [
      {
        id: "P1",
        key: "S1",
        code: "ACCEL_TO_BRAKE",
        ms: 3920,
        endMs: 4200,
        title: PEDAL_EVENT_POOL.ACCEL_TO_BRAKE.title,
        summary: "전환 280ms · 브레이크 최대 62.0%",
        kind: PEDAL_EVENT_POOL.ACCEL_TO_BRAKE.kind,
        transitionMs: 280,
        peakBrakePct: 62,
        deduction: {
          domain: "페달 전환 반응",
          points: 5,
          reason: "급감속 직전 전환 280ms (기준 250ms 초과)",
        },
      },
      {
        id: "P2",
        key: "S2",
        code: "HARD_BRAKE",
        ms: 4200,
        endMs: 6800,
        title: PEDAL_EVENT_POOL.HARD_BRAKE.title,
        summary: "브레이크 최대 62.0% · 도달 210ms",
        kind: PEDAL_EVENT_POOL.HARD_BRAKE.kind,
        peakBrakePct: 62,
        deduction: {
          domain: "급가속/급감속",
          points: 10,
          reason: "브레이크 최대 62.0% (급감속 기준 60% 이상)",
        },
      },
      {
        id: "P3",
        key: "S3",
        code: "THROTTLE_DROP",
        ms: 11800,
        endMs: 14500,
        title: PEDAL_EVENT_POOL.THROTTLE_DROP.title,
        summary: "가속 36% → 16% · 2.7초",
        kind: PEDAL_EVENT_POOL.THROTTLE_DROP.kind,
        peakThrottlePct: 36,
      },
    ],
  },
  {
    id: "DRV-20261105-2115",
    dateLabel: "11월 5일 (목)",
    timeLabel: "21:15",
    routeLabel: "기흥역 → 구성삼거리",
    distanceKm: 11.4,
    durationLabel: "22분",
    score: 94,
    avgTransitionMs: 310,
    overlapCount: 0,
    maxThrottlePct: 52,
    maxBrakePct: 65,
    isLiveSession: false,
    channels: ["전방", "후방", "페달"],
    sampleRateHz: 60,
    segments: [
      {
        id: "P4",
        key: "S1",
        code: "ACCEL_TO_BRAKE",
        ms: 3190,
        endMs: 3500,
        title: PEDAL_EVENT_POOL.ACCEL_TO_BRAKE.title,
        summary: "전환 310ms · 브레이크 최대 65.0%",
        kind: PEDAL_EVENT_POOL.ACCEL_TO_BRAKE.kind,
        transitionMs: 310,
        peakBrakePct: 65,
        deduction: {
          domain: "페달 전환 반응",
          points: 10,
          reason: "급감속 직전 전환 310ms (기준 250ms 초과)",
        },
      },
      {
        id: "P5",
        key: "S2",
        code: "HARD_BRAKE",
        ms: 3500,
        endMs: 6200,
        title: PEDAL_EVENT_POOL.HARD_BRAKE.title,
        summary: "브레이크 최대 65.0% · 도달 240ms",
        kind: PEDAL_EVENT_POOL.HARD_BRAKE.kind,
        peakBrakePct: 65,
        deduction: {
          domain: "급가속/급감속",
          points: 10,
          reason: "브레이크 최대 65.0% (급감속 기준 60% 이상)",
        },
      },
    ],
  },
  {
    id: "DRV-20261103-0820",
    dateLabel: "11월 3일 (화)",
    timeLabel: "08:20",
    routeLabel: "보정동 → 판교역 방면",
    distanceKm: 19.6,
    durationLabel: "36분",
    score: 97,
    avgTransitionMs: 245,
    overlapCount: 0,
    maxThrottlePct: 74,
    maxBrakePct: 54,
    isLiveSession: false,
    channels: ["전방", "후방", "페달"],
    sampleRateHz: 60,
    segments: [
      {
        id: "P6",
        key: "S1",
        code: "HARD_ACCEL",
        ms: 2100,
        endMs: 3900,
        title: PEDAL_EVENT_POOL.HARD_ACCEL.title,
        summary: "가속 최대 74.0% · 도달 190ms",
        kind: PEDAL_EVENT_POOL.HARD_ACCEL.kind,
        peakThrottlePct: 74,
        deduction: {
          domain: "급가속/급감속",
          points: 10,
          reason: "가속 최대 74.0% (급가속 기준 70% 이상)",
        },
      },
      {
        id: "P7",
        key: "S2",
        code: "BRAKE_HOLD",
        ms: 5400,
        endMs: 8000,
        title: PEDAL_EVENT_POOL.BRAKE_HOLD.title,
        summary: "브레이크 최대 54.0% · 유지 2.6초",
        kind: PEDAL_EVENT_POOL.BRAKE_HOLD.kind,
        peakBrakePct: 54,
      },
    ],
  },
];

export function parsePedalCsv60Fps(csvText: string): ParsedFinevuLog {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const samples: PedalLogSample[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i === 0 && line.startsWith("sample_idx")) continue;
    const cols = line.split(",");
    if (cols.length < 5) continue;
    const sampleIdx = Number(cols[0]);
    const timestampMs = Number(cols[1]);
    const throttlePct = Number(cols[2]);
    const brakePct = Number(cols[3]);
    const speedKmh = Number(cols[4]);
    if (
      Number.isNaN(sampleIdx) ||
      Number.isNaN(timestampMs) ||
      Number.isNaN(throttlePct) ||
      Number.isNaN(brakePct) ||
      Number.isNaN(speedKmh)
    ) {
      continue;
    }
    samples.push({
      sampleIdx,
      timestampMs,
      throttlePct,
      brakePct,
      speedKmh,
    });
  }

  if (samples.length === 0) {
    throw new Error("페달 센서 CSV 데이터가 비어 있습니다.");
  }

  const durationMs = samples[samples.length - 1].timestampMs;
  const dtMs = samples.length > 1 ? durationMs / (samples.length - 1) : LOG_DT_MS;

  return {
    samples,
    throttleSeries: samples.map((s) => s.throttlePct),
    brakeSeries: samples.map((s) => s.brakePct),
    speedSeries: samples.map((s) => s.speedKmh),
    dtMs,
    durationMs,
    sampleRateHz: Math.round(1000 / dtMs),
  };
}

function detectTransitions(samples: PedalLogSample[]) {
  const ACTIVE_THRESHOLD = 2.0;
  let lastPedal: "throttle" | "brake" | null = null;
  let lastActiveMs = 0;
  const results: { from: "throttle" | "brake"; to: "throttle" | "brake"; startMs: number; endMs: number; durationMs: number }[] = [];

  for (const s of samples) {
    const throttleOn = s.throttlePct >= ACTIVE_THRESHOLD;
    const brakeOn = s.brakePct >= ACTIVE_THRESHOLD;
    if (throttleOn && !brakeOn) {
      if (lastPedal === "brake" && s.timestampMs > lastActiveMs) {
        results.push({
          from: "brake",
          to: "throttle",
          startMs: lastActiveMs,
          endMs: s.timestampMs,
          durationMs: Math.round(s.timestampMs - lastActiveMs),
        });
      }
      lastPedal = "throttle";
      lastActiveMs = s.timestampMs;
    } else if (brakeOn && !throttleOn) {
      if (lastPedal === "throttle" && s.timestampMs > lastActiveMs) {
        results.push({
          from: "throttle",
          to: "brake",
          startMs: lastActiveMs,
          endMs: s.timestampMs,
          durationMs: Math.round(s.timestampMs - lastActiveMs),
        });
      }
      lastPedal = "brake";
      lastActiveMs = s.timestampMs;
    }
  }
  return results;
}

type ActiveSpan = {
  pedal: "throttle" | "brake";
  startIdx: number;
  endIdx: number;
  startMs: number;
  endMs: number;
  durationMs: number;
  peak: number;
  peakMs: number;
};

function extractActiveSpans(samples: PedalLogSample[], pedal: "throttle" | "brake"): ActiveSpan[] {
  const ACTIVE = 2.0;
  const spans: ActiveSpan[] = [];
  let startIdx = -1;

  const pushSpan = (sIdx: number, eIdx: number) => {
    let peak = 0;
    let peakMs = samples[sIdx].timestampMs;
    for (let i = sIdx; i <= eIdx; i += 1) {
      const v = pedal === "throttle" ? samples[i].throttlePct : samples[i].brakePct;
      if (v > peak) {
        peak = v;
        peakMs = samples[i].timestampMs;
      }
    }
    const startMs = samples[sIdx].timestampMs;
    const endMs = samples[eIdx].timestampMs;
    spans.push({
      pedal,
      startIdx: sIdx,
      endIdx: eIdx,
      startMs,
      endMs,
      durationMs: Math.round(endMs - startMs),
      peak,
      peakMs,
    });
  };

  for (let i = 0; i < samples.length; i += 1) {
    const v = pedal === "throttle" ? samples[i].throttlePct : samples[i].brakePct;
    if (v >= ACTIVE) {
      if (startIdx === -1) startIdx = i;
    } else if (startIdx !== -1) {
      pushSpan(startIdx, i - 1);
      startIdx = -1;
    }
  }
  if (startIdx !== -1) pushSpan(startIdx, samples.length - 1);
  return spans;
}

function maxRiseIn200Ms(samples: PedalLogSample[], span: ActiveSpan): number {
  const windowSamples = 12; // ~200ms at 60Hz
  let maxRise = 0;
  for (let i = span.startIdx; i <= span.endIdx; i += 1) {
    const prevIdx = Math.max(span.startIdx, i - windowSamples);
    const cur = span.pedal === "throttle" ? samples[i].throttlePct : samples[i].brakePct;
    const prev = span.pedal === "throttle" ? samples[prevIdx].throttlePct : samples[prevIdx].brakePct;
    if (cur - prev > maxRise) maxRise = cur - prev;
  }
  return maxRise;
}

export function detectPedalEvents(samples: PedalLogSample[]): DriveSegment[] {
  const ACTIVE = 2.0;
  const detected: Omit<DriveSegment, "id" | "key">[] = [];

  // 1. PEDAL_OVERLAP (throttle >= 2% AND brake >= 2% for >= 50ms)
  let ovStart = -1;
  for (let i = 0; i <= samples.length; i += 1) {
    const both = i < samples.length && samples[i].throttlePct >= ACTIVE && samples[i].brakePct >= ACTIVE;
    if (both && ovStart === -1) {
      ovStart = i;
    } else if (!both && ovStart !== -1) {
      const eIdx = i - 1;
      const durationMs = Math.round(samples[eIdx].timestampMs - samples[ovStart].timestampMs);
      if (durationMs >= 50) {
        let peakT = 0;
        let peakB = 0;
        for (let k = ovStart; k <= eIdx; k += 1) {
          if (samples[k].throttlePct > peakT) peakT = samples[k].throttlePct;
          if (samples[k].brakePct > peakB) peakB = samples[k].brakePct;
        }
        const extraPts = durationMs > 300 ? 10 : 0;
        const points = 25 + extraPts;
        detected.push({
          code: "PEDAL_OVERLAP",
          ms: Math.round(samples[ovStart].timestampMs),
          endMs: Math.round(samples[eIdx].timestampMs),
          title: PEDAL_EVENT_POOL.PEDAL_OVERLAP.title,
          summary: `동시 입력 ${durationMs}ms · 가속 ${peakT.toFixed(1)}% / 브레이크 ${peakB.toFixed(1)}%`,
          kind: PEDAL_EVENT_POOL.PEDAL_OVERLAP.kind,
          peakThrottlePct: Math.round(peakT * 10) / 10,
          peakBrakePct: Math.round(peakB * 10) / 10,
          deduction: {
            domain: "페달 오조작 방지",
            points,
            reason:
              extraPts > 0
                ? `양 페달 동시 입력 ${durationMs}ms (기본 -25점, 300ms 초과 -10점)`
                : `양 페달 동시 입력 ${durationMs}ms (50ms 이상)`,
          },
        });
      }
      ovStart = -1;
    }
  }

  const brakeSpans = extractActiveSpans(samples, "brake");
  const throttleSpans = extractActiveSpans(samples, "throttle");

  // 2. HARD_BRAKE & BRAKE_HOLD
  for (const span of brakeSpans) {
    const rise200 = maxRiseIn200Ms(samples, span);
    if (span.peak >= 60 || rise200 >= 30) {
      const riseMs = Math.max(16, Math.round(span.peakMs - span.startMs));
      detected.push({
        code: "HARD_BRAKE",
        ms: Math.round(span.startMs),
        endMs: Math.round(span.endMs),
        title: PEDAL_EVENT_POOL.HARD_BRAKE.title,
        summary: `브레이크 최대 ${span.peak.toFixed(1)}% · 도달 ${riseMs}ms`,
        kind: PEDAL_EVENT_POOL.HARD_BRAKE.kind,
        peakBrakePct: Math.round(span.peak * 10) / 10,
        deduction: {
          domain: "급가속/급감속",
          points: 10,
          reason:
            span.peak >= 60
              ? `브레이크 최대 ${span.peak.toFixed(1)}% (급감속 기준 60% 이상)`
              : `0.2초 내 브레이크 ${rise200.toFixed(1)}%p 상승 (기준 30%p 이상)`,
        },
      });
    } else {
      // Check contiguous brake >= 30% lasting >= 1000ms
      let holdStart = -1;
      for (let i = span.startIdx; i <= span.endIdx + 1; i += 1) {
        const high = i <= span.endIdx && samples[i].brakePct >= 30;
        if (high && holdStart === -1) {
          holdStart = i;
        } else if (!high && holdStart !== -1) {
          const holdEnd = i - 1;
          const holdMs = samples[holdEnd].timestampMs - samples[holdStart].timestampMs;
          if (holdMs >= 1000) {
            const durSec = (span.durationMs / 1000).toFixed(1);
            detected.push({
              code: "BRAKE_HOLD",
              ms: Math.round(span.startMs),
              endMs: Math.round(span.endMs),
              title: PEDAL_EVENT_POOL.BRAKE_HOLD.title,
              summary: `브레이크 최대 ${span.peak.toFixed(1)}% · 유지 ${durSec}초`,
              kind: PEDAL_EVENT_POOL.BRAKE_HOLD.kind,
              peakBrakePct: Math.round(span.peak * 10) / 10,
            });
            break;
          }
          holdStart = -1;
        }
      }
    }
  }

  // 3. HARD_ACCEL & THROTTLE_DROP
  for (const span of throttleSpans) {
    const rise200 = maxRiseIn200Ms(samples, span);
    if (span.peak >= 70 || rise200 >= 30) {
      const riseMs = Math.max(16, Math.round(span.peakMs - span.startMs));
      detected.push({
        code: "HARD_ACCEL",
        ms: Math.round(span.startMs),
        endMs: Math.round(span.endMs),
        title: PEDAL_EVENT_POOL.HARD_ACCEL.title,
        summary: `가속 최대 ${span.peak.toFixed(1)}% · 도달 ${riseMs}ms`,
        kind: PEDAL_EVENT_POOL.HARD_ACCEL.kind,
        peakThrottlePct: Math.round(span.peak * 10) / 10,
        deduction: {
          domain: "급가속/급감속",
          points: 10,
          reason:
            span.peak >= 70
              ? `가속 최대 ${span.peak.toFixed(1)}% (급가속 기준 70% 이상)`
              : `0.2초 내 가속 ${rise200.toFixed(1)}%p 상승 (기준 30%p 이상)`,
        },
      });
    }

    // Detect THROTTLE_DROP: drop >= 15%p from recent local peak (within 2.5s), then recover >= 10%p
    let peakVal = 0;
    let peakMs = span.startMs;
    let inDrop = false;
    let dropStartVal = 0;
    let dropStartMs = 0;
    let minVal = 100;

    for (let i = span.startIdx; i <= span.endIdx; i += 1) {
      const v = samples[i].throttlePct;
      const t = samples[i].timestampMs;
      if (!inDrop) {
        if (v >= peakVal || t - peakMs > 2500) {
          peakVal = v;
          peakMs = t;
        } else if (peakVal - v >= 15) {
          inDrop = true;
          dropStartVal = peakVal;
          dropStartMs = peakMs;
          minVal = v;
        }
      } else {
        if (v < minVal) {
          minVal = v;
        } else if (v - minVal >= 10) {
          const durSec = ((t - dropStartMs) / 1000).toFixed(1);
          detected.push({
            code: "THROTTLE_DROP",
            ms: Math.round(dropStartMs),
            endMs: Math.round(t),
            title: PEDAL_EVENT_POOL.THROTTLE_DROP.title,
            summary: `가속 ${Math.round(dropStartVal)}% → ${Math.round(minVal)}% · ${durSec}초`,
            kind: PEDAL_EVENT_POOL.THROTTLE_DROP.kind,
            peakThrottlePct: Math.round(dropStartVal),
          });
          inDrop = false;
          peakVal = v;
          peakMs = t;
        }
      }
    }
  }

  // 4. ACCEL_TO_BRAKE, BRAKE_TO_ACCEL & COASTING
  const orderedSpans = [...brakeSpans, ...throttleSpans].sort((a, b) => a.startMs - b.startMs);
  for (let i = 0; i < orderedSpans.length - 1; i += 1) {
    const prev = orderedSpans[i];
    const next = orderedSpans[i + 1];
    const gapMs = Math.round(next.startMs - prev.endMs);
    if (gapMs <= 0) continue;

    if (prev.pedal === "throttle" && next.pedal === "throttle") {
      if (gapMs >= 500) {
        const durSec = (gapMs / 1000).toFixed(1);
        detected.push({
          code: "COASTING",
          ms: Math.round(prev.endMs),
          endMs: Math.round(next.startMs),
          title: PEDAL_EVENT_POOL.COASTING.title,
          summary: `페달 해제 ${durSec}초`,
          kind: PEDAL_EVENT_POOL.COASTING.kind,
        });
      }
      continue;
    }

    if (prev.pedal === next.pedal || gapMs > 1000) continue;
    const transitionMs = gapMs;

    if (prev.pedal === "throttle" && next.pedal === "brake") {
      const nextIsHardBrake = next.peak >= 60 || maxRiseIn200Ms(samples, next) >= 30;
      const deductionPoints =
        nextIsHardBrake && transitionMs > 250
          ? Math.min(30, Math.ceil((transitionMs - 250) / 50) * 5)
          : 0;
      detected.push({
        code: "ACCEL_TO_BRAKE",
        ms: Math.round(prev.endMs),
        endMs: Math.round(next.endMs),
        title: PEDAL_EVENT_POOL.ACCEL_TO_BRAKE.title,
        summary: `전환 ${transitionMs}ms · 브레이크 최대 ${next.peak.toFixed(1)}%`,
        kind: PEDAL_EVENT_POOL.ACCEL_TO_BRAKE.kind,
        transitionMs,
        peakBrakePct: Math.round(next.peak * 10) / 10,
        ...(deductionPoints > 0
          ? {
              deduction: {
                domain: "페달 전환 반응",
                points: deductionPoints,
                reason: `급감속 직전 전환 ${transitionMs}ms (기준 250ms 초과)`,
              },
            }
          : {}),
      });
    } else if (
      prev.pedal === "brake" &&
      next.pedal === "throttle" &&
      (prev.peak >= 20 || prev.durationMs >= 500)
    ) {
      let earlyPeak = 0;
      for (let k = next.startIdx; k <= next.endIdx && samples[k].timestampMs <= next.startMs + 1500; k += 1) {
        if (samples[k].throttlePct > earlyPeak) earlyPeak = samples[k].throttlePct;
      }
      detected.push({
        code: "BRAKE_TO_ACCEL",
        ms: Math.round(prev.endMs),
        endMs: Math.round(Math.min(next.endMs, next.startMs + 1000)),
        title: PEDAL_EVENT_POOL.BRAKE_TO_ACCEL.title,
        summary: `전환 ${transitionMs}ms · 가속 최대 ${earlyPeak.toFixed(1)}%`,
        kind: PEDAL_EVENT_POOL.BRAKE_TO_ACCEL.kind,
        transitionMs,
        peakThrottlePct: Math.round(earlyPeak * 10) / 10,
      });
    }
  }

  return detected
    .sort((a, b) => a.ms - b.ms)
    .map((item, idx) => ({
      ...item,
      id: `E${idx + 1}`,
      key: `S${idx + 1}`,
    }));
}

export function analyzePedalLog(log: ParsedFinevuLog): AnalyzedFinevuSession {
  const { samples } = log;
  const total = samples.length;
  const ACTIVE = 2.0;

  let accelSamples = 0;
  let brakeSamples = 0;
  let coastSamples = 0;
  let overlapSamples = 0;
  let maxThrottlePct = 0;
  let maxBrakePct = 0;
  let speedSum = 0;
  let maxSpeedKmh = 0;

  const throttleBuckets = [0, 0, 0, 0, 0];
  const brakeBuckets = [0, 0, 0, 0, 0];

  let prevOverlap = false;
  let overlapCount = 0;

  for (const s of samples) {
    const tOn = s.throttlePct >= ACTIVE;
    const bOn = s.brakePct >= ACTIVE;
    const both = tOn && bOn;

    if (both) {
      overlapSamples += 1;
      if (!prevOverlap) overlapCount += 1;
    } else if (tOn) {
      accelSamples += 1;
    } else if (bOn) {
      brakeSamples += 1;
    } else {
      coastSamples += 1;
    }
    prevOverlap = both;

    if (s.throttlePct > maxThrottlePct) maxThrottlePct = s.throttlePct;
    if (s.brakePct > maxBrakePct) maxBrakePct = s.brakePct;
    speedSum += s.speedKmh;
    if (s.speedKmh > maxSpeedKmh) maxSpeedKmh = s.speedKmh;

    if (tOn) {
      if (s.throttlePct < 10) throttleBuckets[0] += 1;
      else if (s.throttlePct < 25) throttleBuckets[1] += 1;
      else if (s.throttlePct < 40) throttleBuckets[2] += 1;
      else if (s.throttlePct < 60) throttleBuckets[3] += 1;
      else throttleBuckets[4] += 1;
    }

    if (bOn) {
      if (s.brakePct < 20) brakeBuckets[0] += 1;
      else if (s.brakePct < 40) brakeBuckets[1] += 1;
      else if (s.brakePct < 60) brakeBuckets[2] += 1;
      else if (s.brakePct < 80) brakeBuckets[3] += 1;
      else brakeBuckets[4] += 1;
    }
  }

  const accelPct = Math.round((accelSamples / total) * 100);
  const brakePct = Math.round((brakeSamples / total) * 100);
  const overlapSharePct = Math.round((overlapSamples / total) * 100);
  const coastPct = Math.max(0, 100 - accelPct - brakePct - overlapSharePct);

  const detectedTransitions = detectTransitions(samples);
  const transitionDurationsMs = detectedTransitions.map((t) => t.durationMs);
  const brakeTransitions = detectedTransitions.filter((t) => t.to === "brake");
  const avgTransitionMs =
    transitionDurationsMs.length > 0
      ? Math.round(transitionDurationsMs.reduce((a, b) => a + b, 0) / transitionDurationsMs.length)
      : 280;

  const transitionBuckets = [0, 0, 0, 0];
  for (const ms of transitionDurationsMs) {
    if (ms < 200) transitionBuckets[0] += 1;
    else if (ms < 300) transitionBuckets[1] += 1;
    else if (ms < 400) transitionBuckets[2] += 1;
    else transitionBuckets[3] += 1;
  }

  const activeThrottleTotal = Math.max(1, throttleBuckets.reduce((a, b) => a + b, 0));
  const activeBrakeTotal = Math.max(1, brakeBuckets.reduce((a, b) => a + b, 0));

  const throttleHistogram: HistogramBin[] = [
    { label: "0–10", value: Math.round((throttleBuckets[0] / activeThrottleTotal) * 100) },
    { label: "10–25", value: Math.round((throttleBuckets[1] / activeThrottleTotal) * 100) },
    { label: "25–40", value: Math.round((throttleBuckets[2] / activeThrottleTotal) * 100) },
    { label: "40–60", value: Math.round((throttleBuckets[3] / activeThrottleTotal) * 100) },
    { label: "60+", value: Math.round((throttleBuckets[4] / activeThrottleTotal) * 100) },
  ];

  const brakeHistogram: HistogramBin[] = [
    { label: "0–20", value: Math.round((brakeBuckets[0] / activeBrakeTotal) * 100) },
    { label: "20–40", value: Math.round((brakeBuckets[1] / activeBrakeTotal) * 100) },
    { label: "40–60", value: Math.round((brakeBuckets[2] / activeBrakeTotal) * 100) },
    { label: "60–80", value: Math.round((brakeBuckets[3] / activeBrakeTotal) * 100) },
    { label: "80+", value: Math.round((brakeBuckets[4] / activeBrakeTotal) * 100) },
  ];

  const transitionHistogram: HistogramBin[] = [
    { label: "<200", value: transitionBuckets[0] },
    { label: "200–300", value: transitionBuckets[1] },
    { label: "300–400", value: transitionBuckets[2] },
    { label: "400+", value: transitionBuckets[3] },
  ];

  const segments = detectPedalEvents(samples);

  const bands = detectedTransitions.map((t) => ({
    from: t.startMs,
    to: t.endMs,
    color: t.to === "brake" ? "rgba(226, 64, 84, 0.10)" : "rgba(36, 108, 226, 0.08)",
  }));

  const misoperationDeduct = segments
    .filter((s) => s.deduction?.domain === "페달 오조작 방지")
    .reduce((sum, s) => sum + (s.deduction?.points ?? 0), 0);
  const harshDeduct = segments
    .filter((s) => s.deduction?.domain === "급가속/급감속")
    .reduce((sum, s) => sum + (s.deduction?.points ?? 0), 0);
  const reactionDeduct = segments
    .filter((s) => s.deduction?.domain === "페달 전환 반응")
    .reduce((sum, s) => sum + (s.deduction?.points ?? 0), 0);

  const misoperationScore = Math.max(0, 100 - misoperationDeduct);
  const harshScore = Math.max(0, 100 - harshDeduct);
  const reactionScore = Math.max(0, 100 - reactionDeduct);

  const overallSessionScore = Math.round(
    misoperationScore * 0.4 + harshScore * 0.35 + reactionScore * 0.25,
  );

  const domainScores: DomainScore[] = [
    {
      ...BASELINE_SUMMARY.domains[0],
      score: Math.round(BASELINE_SUMMARY.domains[0].score * 0.7 + misoperationScore * 0.3),
    },
    {
      ...BASELINE_SUMMARY.domains[1],
      score: Math.round(BASELINE_SUMMARY.domains[1].score * 0.7 + harshScore * 0.3),
    },
    {
      ...BASELINE_SUMMARY.domains[2],
      score: Math.round(BASELINE_SUMMARY.domains[2].score * 0.7 + reactionScore * 0.3),
    },
  ];

  const drive: DriveRecord = {
    id: PENDING_DRIVE_INFO.id,
    dateLabel: PENDING_DRIVE_INFO.dateLabel,
    timeLabel: PENDING_DRIVE_INFO.timeLabel,
    routeLabel: PENDING_DRIVE_INFO.routeLabel,
    distanceKm: PENDING_DRIVE_INFO.distanceKm,
    durationLabel: PENDING_DRIVE_INFO.durationLabel,
    score: overallSessionScore,
    avgTransitionMs,
    overlapCount,
    maxThrottlePct: Math.round(maxThrottlePct * 10) / 10,
    maxBrakePct: Math.round(maxBrakePct * 10) / 10,
    isLiveSession: true,
    channels: ["전방", "후방", "페달"],
    sampleRateHz: log.sampleRateHz,
    segments,
  };

  return {
    drive,
    log,
    usage: {
      accel: accelPct,
      brake: brakePct,
      coast: coastPct,
      overlap: overlapSharePct,
    },
    metrics: {
      avgTransitionMs,
      transitionCount: detectedTransitions.length,
      brakeTransitionCount: brakeTransitions.length,
      overlapCount,
      overlapMs: Math.round(overlapSamples * log.dtMs),
      maxThrottlePct: Math.round(maxThrottlePct * 10) / 10,
      maxBrakePct: Math.round(maxBrakePct * 10) / 10,
      avgSpeedKmh: Math.round((speedSum / total) * 10) / 10,
      maxSpeedKmh: Math.round(maxSpeedKmh * 10) / 10,
    },
    throttleHistogram,
    brakeHistogram,
    transitionHistogram,
    transitionDurationsMs,
    bands,
    domainScores,
  };
}
