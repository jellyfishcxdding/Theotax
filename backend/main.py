from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator, Dict

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from core.config import settings
from core.database import init_db
from routes.agent_hitl import router as agent_hitl_router
from routes.session import router as session_router


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    init_db()
    yield


app = FastAPI(
    title="TheoTax API",
    description="Dual-POV 20x20 Isometric City & Living Fiscal Simulation Backend",
    version="0.6.0",
    lifespan=lifespan,
)

allowed_origins = list(
    dict.fromkeys(
        [
            settings.FRONTEND_ORIGIN,
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]
    )
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(session_router)
app.include_router(agent_hitl_router)


@app.get("/health")
def health_check() -> Dict[str, str]:
    return {"status": "ok"}
