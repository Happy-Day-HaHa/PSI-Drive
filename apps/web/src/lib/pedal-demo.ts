export type PedalLabel = "accelerator" | "brake" | "none" | null;
export type PedalSample = { time_ms: number; label: PedalLabel };
export type PedalResult = {
  video: string;
  duration_ms: number;
  method: string;
  samples: PedalSample[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function parsePedalResult(value: unknown): PedalResult {
  if (!isRecord(value)) throw new Error("최상위 값은 객체여야 합니다.");
  const { video, duration_ms, method, samples } = value;
  // Keep video paths relative to the configured origin.
  if (typeof video !== "string" || !/^\/(?!\/)[^\\\s?#]+$/.test(video)) {
    throw new Error("video는 로컬 웹 루트 기준 경로여야 합니다.");
  }
  if (typeof duration_ms !== "number" || !Number.isSafeInteger(duration_ms) || duration_ms <= 0) {
    throw new Error("duration_ms는 양의 정수여야 합니다.");
  }
  if (typeof method !== "string" || !method.trim()) throw new Error("method가 비어 있습니다.");
  if (!Array.isArray(samples) || samples.length === 0) throw new Error("samples가 비어 있습니다.");
  let previous = -1;
  const checked = samples.map((sample, index): PedalSample => {
    if (!isRecord(sample)) throw new Error(`samples[${index}]는 객체여야 합니다.`);
    const { time_ms, label } = sample;
    if (typeof time_ms !== "number" || !Number.isSafeInteger(time_ms) ||
        time_ms < 0 || time_ms >= duration_ms || time_ms <= previous || (index === 0 && time_ms !== 0)) {
      throw new Error(`samples[${index}]의 시각이 계약과 다릅니다. 0ms부터 중복 없이 증가해야 합니다.`);
    }
    if (label !== "accelerator" && label !== "brake" && label !== "none" && label !== null) {
      throw new Error(`samples[${index}]의 label이 잘못되었습니다.`);
    }
    previous = time_ms;
    return { time_ms, label };
  });
  return { video, duration_ms, method, samples: checked };
}

export function sampleAt(result: PedalResult, timeMs: number): PedalSample {
  // At the end, retain the last sample and show the playhead at 100%.
  const time = Math.max(0, Math.min(result.duration_ms, timeMs));
  let low = 0;
  let high = result.samples.length;
  while (low + 1 < high) {
    const mid = Math.floor((low + high) / 2);
    if (result.samples[mid].time_ms <= time) low = mid;
    else high = mid;
  }
  return result.samples[low];
}

export function pedalSegments(result: PedalResult) {
  const segments: { start: number; end: number; label: PedalLabel }[] = [];
  result.samples.forEach((sample, index) => {
    const end = result.samples[index + 1]?.time_ms ?? result.duration_ms;
    const previous = segments[segments.length - 1];
    if (previous && previous.label === sample.label) previous.end = end;
    else segments.push({ start: sample.time_ms, end, label: sample.label });
  });
  return segments;
}

export type PedalAnalysis = {
  analysis_id: string;
  source_sha256: string;
  result: PedalResult;
};

export function parsePedalAnalysis(value: unknown): PedalAnalysis {
  if (!isRecord(value) || typeof value.analysis_id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value.analysis_id) ||
      typeof value.source_sha256 !== "string" || !/^[0-9a-f]{64}$/.test(value.source_sha256)) {
    throw new Error("응답의 요청 ID 또는 입력 해시가 올바르지 않습니다.");
  }
  const result = parsePedalResult(value.result);
  if (result.video !== `/v1/pedal-analyses/${value.analysis_id}/video`) {
    throw new Error("분석 결과와 업로드 영상의 요청 ID가 일치하지 않습니다.");
  }
  return { analysis_id: value.analysis_id, source_sha256: value.source_sha256, result };
}
