// PSI Vision API 응답 타입. 시간은 모두 정수 µs, 좌표는 0~1 정규화.

export type Box = [number, number, number, number];
export type Zone = "accel" | "brake" | "between" | "ambiguous" | "unknown";
export type Mode = "driving" | "experiment";
export type SessionStatus = "uploading" | "preparing" | "ready" | "queued" | "analyzing" | "completed" | "failed";

export type VisionErrorInfo = { code: string; message: string; hint: string | null };
export type Warning = { code: string; message: string };

export type VideoInfo = { width: number; height: number; fps: number; frame_count: number; duration_us: number; codec: string };

export type Calibration = { start_frame?: number; start_time_us?: number; accel: Box; brake: Box; foot: Box };

export type SessionSummary = {
  config_version: string;
  tracking_coverage: number;
  switch_count: number;
  valid_switch_count: number;
  median_transition_us: number | null;
  score: number | null;
  score_kind: "driving" | "experiment" | null;
  score_components: Record<string, number | null> | null;
};

export type Session = {
  id: string;
  created_at: string;
  updated_at: string;
  expires_at: string;
  status: SessionStatus;
  stage: string;
  progress: number;
  mode: Mode;
  participant: string | null;
  protocol: { name: string; repetitions: number } | null;
  original_filename: string;
  size_bytes: number;
  source_info?: VideoInfo;
  video_info?: VideoInfo;
  original_deleted?: boolean;
  warnings: Warning[];
  analysis_warnings?: Warning[];
  error: VisionErrorInfo | null;
  calibration: Calibration | null;
  summary: SessionSummary | null;
};

export type VisionStatus = {
  available: boolean;
  config_version: string;
  opencv: string;
  ffmpeg: boolean;
  tracker: string;
  detector: string | null;
  limits: { max_upload_mb: number; min_duration_s: number; max_duration_s: number; min_short_side_px: number; allowed_extensions: string[] };
  retention_hours: number;
  protocols: Record<string, { label: string; instruction: string }>;
  default_repetitions: number;
};

export type VisionEvent = {
  type: string;
  label: string;
  t_us: number;
  uncertainty_us: number;
  frame_index: number;
  zone?: Zone;
  transition_id?: string;
};

export type Transition = {
  id: string;
  kind: "switch" | "return";
  from: "accel" | "brake";
  to: "accel" | "brake";
  direction: string;
  label: string;
  start_us: number;
  end_us: number;
  duration_us: number;
  zone_exit_us: number;
  zone_enter_us: number;
  zone_gap_us: number;
  timing_basis: "movement" | "zone";
  uncertainty_us: number;
  valid: boolean;
  status: "measured" | "tracking_gap" | "ambiguous_path";
  path_length: number;
  displacement: number;
  path_efficiency: number | null;
  reversals: number;
  peak_speed: number | null;
};

export type DurationStats = { count: number; mean_us: number | null; median_us: number | null; std_us: number | null; cv: number | null; min_us: number | null; max_us: number | null };

export type ScoreComponent = { score: number | null; weight: number; value: unknown; detail: string; reason: string | null };

export type Score = {
  label: string;
  kind: "driving" | "experiment";
  config_version: string;
  available: boolean;
  overall: number | null;
  reasons: string[];
  components: Record<string, ScoreComponent>;
  reaction_time: { available: boolean; reason: string };
  feedback: string[];
  disclaimer: string;
  protocol?: { name: string; repetitions: number; expected: string[] };
};

export type Segment = { zone: Zone; start: number; end: number; start_us: number; end_us: number; duration_us: number };

export type Analysis = {
  schema: string;
  session_id: string;
  config_version: string;
  mode: Mode;
  engine: { tracker: string; opencv: string; detector: string | null };
  video: VideoInfo & { analysis_width: number; analysis_height: number; stride: number; frame_interval_us: number; analyzed_frames: number };
  calibration: Calibration & { start_frame: number };
  measurement_basis: string;
  tracking: { coverage: number; tracked_frames: number; lost_frames: number; mean_confidence: number | null; lost_segments: { start_us: number; end_us: number; duration_us: number }[] };
  segments: Segment[];
  events: VisionEvent[];
  transitions: Transition[];
  summary: {
    switch_count: number;
    valid_switch_count: number;
    excluded_switch_count: number;
    return_count: number;
    all: DurationStats;
    by_direction: Record<string, DurationStats>;
    time_in_zone_us: Record<Zone, number>;
  };
  motion: { unit: string; pedal_distance_px: number; total_path_length: number; peak_speed: number | null; median_speed: number | null; reversal_count: number; return_count: number };
  patterns: { rapid_alternations: { start_us: number; end_us: number; count: number }[]; sudden_changes: { start_us: number; end_us: number; peak: number }[] };
  warnings: Warning[];
  score: Score | null;
};

export type TrackFrame = {
  index: number;
  t_us: number;
  status: "tracked" | "lost";
  confidence: number;
  zone: Zone;
  raw_zone?: Zone;
  box?: Box;
  center?: [number, number];
  coverage?: Record<string, number>;
  camera_shift?: [number, number];
  speed?: number | null;
  heading_deg?: number | null;
};

export type Track = { schema: string; config_version: string; analysis_size: [number, number]; frame_interval_us: number; regions: { accel: Box; brake: Box }; frames: TrackFrame[] };
