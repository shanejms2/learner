from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from deps import get_current_user
from models import User
from transcription import transcribe_audio_bytes

router = APIRouter(tags=["transcribe"])


@router.post("/api/transcribe")
async def transcribe(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    content = await file.read()
    try:
        text = await transcribe_audio_bytes(content, content_type=file.content_type)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except RuntimeError as e:
        msg = str(e)
        if "OPENROUTER_API_KEY" in msg:
            raise HTTPException(
                status_code=503, detail="Voice transcription is not configured"
            ) from e
        raise HTTPException(
            status_code=502,
            detail="Could not transcribe your recording. Please try again.",
        ) from e
    return {"text": text}
