"""Small local upload demo. Each request runs the pixel analyzer afresh."""
import hashlib
import logging
from pathlib import Path
import subprocess
import sys
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

ROOT = Path(__file__).resolve().parents[3]
DATA_DIR = ROOT / "out/pedal-upload-demo"
CONFIG = ROOT / "data/real-driving/pedal-demo-selection/rule-probe.json"
ANALYZER = ROOT / "tools/pedal_demo/analyze.py"
MAX_BYTES = 50 * 1024 * 1024
TIMEOUT_SECONDS = 60
logger = logging.getLogger("uvicorn.error")
router = APIRouter(prefix="/v1/pedal-analyses", tags=["pedal-demo"])


class Sample(BaseModel):
    model_config = ConfigDict(strict=True)
    time_ms: int = Field(ge=0)
    label: Literal["accelerator", "brake", "none"] | None


class Result(BaseModel):
    model_config = ConfigDict(strict=True)
    video: str
    duration_ms: int = Field(gt=0)
    method: str = Field(min_length=1)
    samples: list[Sample] = Field(min_length=1)

    @model_validator(mode="after")
    def check_timestamps(self):
        previous = -1
        for index, sample in enumerate(self.samples):
            if (sample.time_ms <= previous or sample.time_ms >= self.duration_ms
                    or (index == 0 and sample.time_ms != 0)):
                raise ValueError("Invalid sample timestamps")
            previous = sample.time_ms
        if not self.method.strip():
            raise ValueError("Missing method")
        return self


class Analysis(BaseModel):
    analysis_id: UUID
    source_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    result: Result


@router.post("", response_model=Analysis)
def create_analysis(video: UploadFile):
    analysis_id = uuid4()
    folder = DATA_DIR / str(analysis_id)
    source = folder / "input.mp4"
    output = folder / "result.json"
    video_url = f"/v1/pedal-analyses/{analysis_id}/video"
    digest = hashlib.sha256()
    size = 0
    try:
        folder.mkdir(parents=True)
        with source.open("wb") as stream:
            while chunk := video.file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_BYTES:
                    raise HTTPException(413, "영상은 50 MiB 이하로 선택해 주세요.")
                digest.update(chunk)
                stream.write(chunk)
        if size == 0:
            raise HTTPException(422, "빈 영상 파일입니다. 샘플 MP4를 선택해 주세요.")
        source_hash = digest.hexdigest()
        logger.info("pedal analysis_start id=%s sha256=%s bytes=%s input=%s", analysis_id, source_hash, size, source)
        if not CONFIG.is_file() or not ANALYZER.is_file():
            raise HTTPException(500, "서버 분석 설정이 준비되지 않았습니다. 서버 로그를 확인해 주세요.")
        completed = subprocess.run(
            [sys.executable, str(ANALYZER), "--video", str(source),
             "--config", str(CONFIG), "--out", str(output),
             "--web-video", video_url, "--require-demo-format"],
            capture_output=True, text=True, timeout=TIMEOUT_SECONDS, check=False,
        )
        if completed.returncode != 0:
            logger.error("pedal analysis_failed id=%s exit=%s stderr=%s", analysis_id, completed.returncode, completed.stderr[-6000:])
            raise HTTPException(422, "영상을 분석하지 못했습니다. 손상 여부와 샘플 형식(960×540, 25fps CFR)을 확인해 주세요. 계속 실패하면 서버 로그와 분석 설정을 확인해 주세요.")
        try:
            result = Result.model_validate_json(output.read_text())
            if result.video != video_url:
                raise ValueError("Analyzer returned another video's URL")
        except (OSError, ValueError, ValidationError) as error:
            logger.exception("pedal invalid_result id=%s", analysis_id)
            raise HTTPException(502, "분석 결과 형식이 올바르지 않습니다. 서버 로그를 확인해 주세요.") from error
        response = Analysis(analysis_id=analysis_id, source_sha256=source_hash, result=result)
        # Only a complete, validated success becomes accessible via GET.
        temporary = folder / "success.tmp"
        temporary.write_text(response.model_dump_json(indent=2))
        temporary.replace(folder / "success.json")
        logger.info("pedal analysis_complete id=%s sha256=%s samples=%s duration_ms=%s stdout=%s", analysis_id, source_hash, len(result.samples), result.duration_ms, completed.stdout.strip())
        return response
    except subprocess.TimeoutExpired as error:
        logger.exception("pedal analysis_timeout id=%s", analysis_id)
        raise HTTPException(504, "분석 제한 시간(60초)을 초과했습니다. 짧은 샘플로 다시 시도해 주세요.") from error
    except OSError as error:
        logger.exception("pedal server_error id=%s", analysis_id)
        raise HTTPException(500, "서버에서 파일 저장 또는 분석 실행에 실패했습니다. 서버 로그를 확인해 주세요.") from error
    finally:
        video.file.close()
        if not (folder / "success.json").exists():
            source.unlink(missing_ok=True)
            output.unlink(missing_ok=True)


@router.get("/{analysis_id}/video")
def get_video(analysis_id: UUID):
    folder = DATA_DIR / str(analysis_id)
    source = folder / "input.mp4"
    if not (folder / "success.json").is_file() or not source.is_file():
        raise HTTPException(404, "완료된 분석 영상을 찾을 수 없습니다.")
    return FileResponse(source, media_type="video/mp4", headers={"Cache-Control": "no-store"})
