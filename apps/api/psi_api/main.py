import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from psi_api.vision.routes import router as vision_router
from psi_api.vision.routes import store as vision_store

DEFAULT_ORIGINS = "http://localhost:3000,http://127.0.0.1:3000,https://psi-drive.pages.dev"


@asynccontextmanager
async def lifespan(_: FastAPI):
    vision_store().recover_interrupted()
    vision_store().purge_expired()
    yield


app = FastAPI(title="PSI Studio API", version="0.2.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.environ.get("PSI_CORS_ORIGINS", DEFAULT_ORIGINS).split(",") if origin.strip()],
    allow_origin_regex=r"https://[a-z0-9-]+\.psi-drive\.pages\.dev",  # Pages 미리보기 배포
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)
app.include_router(vision_router)


@app.middleware("http")
async def private_network_access(request, call_next):  # noqa: ANN001, ANN201
    """배포된 HTTPS 화면(psi-drive.pages.dev)이 사용자 PC의 로컬 API(localhost)를 부를 수 있게 한다 (Chrome PNA)."""
    response = await call_next(request)
    if request.headers.get("access-control-request-private-network") == "true":
        response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "psi-api"}
