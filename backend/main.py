"""Learner API — FastAPI + async SQLAlchemy + OpenRouter-backed generation."""

import os
from pathlib import Path

from dotenv import load_dotenv

# Load repo-root .env for local uvicorn (Compose uses env_file instead).
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import models  # noqa: F401 — register ORM metadata
from database import Base, engine
from migrate import run_migrations
from routers.auth import router as auth_router
from routers.explanations import router as explanations_router
from routers.learn import router as learn_router
from routers.review import router as review_router
from routers.topics import router as topics_router
from routers.tags import router as tags_router
from routers.transcribe import router as transcribe_router


def _cors_origins() -> list[str]:
    raw = os.environ.get(
        "CORS_ORIGINS",
        "http://127.0.0.1:3001,http://localhost:3001",
    )
    return [o.strip() for o in raw.split(",") if o.strip()]


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await run_migrations(conn)
    yield


app = FastAPI(title="Learner API", version="0.4.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(topics_router)
app.include_router(learn_router)
app.include_router(review_router)
app.include_router(explanations_router)
app.include_router(tags_router)
app.include_router(transcribe_router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
