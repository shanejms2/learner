import base64
import logging
import os

import httpx

logger = logging.getLogger(__name__)

MAX_AUDIO_BYTES = 10 * 1024 * 1024


def audio_format_from_content_type(content_type: str | None) -> str:
    ct = (content_type or "").lower()
    if "webm" in ct:
        return "webm"
    if "ogg" in ct:
        return "ogg"
    if "mp4" in ct or "m4a" in ct:
        return "m4a"
    if "mpeg" in ct or "mp3" in ct:
        return "mp3"
    if "wav" in ct:
        return "wav"
    if "flac" in ct:
        return "flac"
    return "webm"


async def transcribe_audio_bytes(
    content: bytes,
    *,
    content_type: str | None,
) -> str:
    api_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY is not set")

    if len(content) < 64:
        raise ValueError("Recording too short")
    if len(content) > MAX_AUDIO_BYTES:
        raise ValueError("Recording too long — try a shorter answer")

    model = os.environ.get("OPENROUTER_STT_MODEL", "openai/whisper-large-v3").strip()
    audio_format = audio_format_from_content_type(content_type)

    payload = {
        "model": model,
        "input_audio": {
            "data": base64.b64encode(content).decode("ascii"),
            "format": audio_format,
        },
    }

    async with httpx.AsyncClient(timeout=90.0) as client:
        response = await client.post(
            "https://openrouter.ai/api/v1/audio/transcriptions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "HTTP-Referer": os.environ.get(
                    "OPENROUTER_HTTP_REFERER", "https://learner.local"
                ),
                "X-Title": "Learner",
            },
            json=payload,
        )

    if not response.is_success:
        body = response.text[:500]
        logger.warning("OpenRouter STT failed %s: %s", response.status_code, body)
        raise RuntimeError("Could not transcribe audio")

    data = response.json()
    text = (data.get("text") or "").strip()
    if not text:
        raise ValueError("Could not make out any words — try again")
    return text
