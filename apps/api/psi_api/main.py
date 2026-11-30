from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from psi_api.pedal import router as pedal_router

app = FastAPI(title="PSI Studio API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:3000", "http://localhost:3000"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Range"],
    expose_headers=["Accept-Ranges", "Content-Range"],
)
app.include_router(pedal_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "psi-api"}
