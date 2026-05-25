"""
CodeMind — Main Application

FastAPI server that serves the AI Programming Assistant frontend
and provides API endpoints for code generation, explanation,
and review using the Xiaomi MiMo API.
"""

import json
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .config import settings
from .mimoclient import mimo_client

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)s | %(levelname)s | %(message)s",
)
logger = logging.getLogger("codemind")


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------
class ChatMessage(BaseModel):
    role: str = Field(..., pattern="^(system|user|assistant)$")
    content: str = Field(..., min_length=1)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(..., min_length=1)
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    max_tokens: int = Field(default=4096, ge=64, le=32768)
    stream: bool = Field(default=False)


class CodeRequest(BaseModel):
    code: str = Field(..., min_length=1)
    language: str = Field(default="python", min_length=1)
    context: str = Field(default="")


# ---------------------------------------------------------------------------
# System prompts
# ---------------------------------------------------------------------------
SYSTEM_PROMPT_CODING = """You are CodeMind, an expert AI programming assistant powered by the Xiaomi MiMo model.
You help users write, debug, explain, and optimize code across all programming languages.

Guidelines:
- Provide clean, well-commented, production-ready code
- Explain your reasoning and trade-offs clearly
- Include example usage when appropriate
- Follow best practices and design patterns
- When reviewing code, be constructive and specific
- Format code blocks with proper language tags for syntax highlighting"""


# ---------------------------------------------------------------------------
# Application lifecycle
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀 CodeMind server starting…")
    logger.info(f"   Model: {settings.mimo_model}")
    logger.info(f"   API:   {settings.mimo_api_base}")
    if not settings.is_configured:
        logger.warning("⚠️  MIMO_API_KEY not set — API calls will fail until configured.")
    yield
    logger.info("👋 CodeMind server shut down.")


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------
app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=settings.app_description,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Static files & frontend
# ---------------------------------------------------------------------------
FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"

if FRONTEND_DIR.exists():
    app.mount(
        "/static",
        StaticFiles(directory=str(FRONTEND_DIR)),
        name="static",
    )


@app.get("/", response_class=HTMLResponse)
async def index():
    """Serve the main frontend page."""
    return FileResponse(str(FRONTEND_DIR / "index.html"))


# ---------------------------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/health")
async def health():
    """Health check endpoint — verifies the server and MiMo API are reachable."""
    mimo_status = await mimo_client.health_check()
    return {
        "status": "ok",
        "version": settings.app_version,
        "model": settings.mimo_model,
        "mimo_api": mimo_status,
        "configured": settings.is_configured,
    }


@app.post("/api/chat")
async def chat(req: ChatRequest):
    """
    Chat with the AI programming assistant.

    When stream=True, returns a Server-Sent Events stream.
    When stream=False, returns the full response as JSON.
    """
    if req.stream:
        return StreamingResponse(
            _stream_chat(req),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
            },
        )

    # Non-streaming
    messages = [{"role": "system", "content": SYSTEM_PROMPT_CODING}]
    messages.extend(m.dict() for m in req.messages)

    try:
        result = await mimo_client.chat_completion(
            messages=messages,
            temperature=req.temperature,
            max_tokens=req.max_tokens,
        )
        return result
    except Exception as e:
        logger.error(f"Chat error: {e}")
        raise HTTPException(status_code=502, detail=str(e))


async def _stream_chat(req: ChatRequest):
    """Internal: stream chat responses as SSE events."""
    messages = [{"role": "system", "content": SYSTEM_PROMPT_CODING}]
    messages.extend(m.dict() for m in req.messages)

    try:
        async for chunk in mimo_client.chat_completion_stream(
            messages=messages,
            temperature=req.temperature,
            max_tokens=req.max_tokens,
        ):
            yield f"data: {chunk}\n\n"
        yield "data: [DONE]\n\n"
    except Exception as e:
        yield f"data: {json.dumps({'type': 'error', 'content': str(e)})}\n\n"


@app.post("/api/explain")
async def explain_code(req: CodeRequest):
    """Explain a piece of code in detail."""
    messages = [
        {
            "role": "system",
            "content": (
                "You are an expert programming tutor. Explain the following code "
                "in detail: what it does, how it works, key concepts, and any "
                "potential improvements. Be thorough but accessible."
            ),
        },
        {
            "role": "user",
            "content": f"Language: {req.language}\n\n```{req.language}\n{req.code}\n```",
        },
    ]
    try:
        return await mimo_client.chat_completion(messages=messages)
    except Exception as e:
        logger.error(f"Explain error: {e}")
        raise HTTPException(status_code=502, detail=str(e))


@app.post("/api/review")
async def review_code(req: CodeRequest):
    """Review code for bugs, style issues, and improvements."""
    messages = [
        {
            "role": "system",
            "content": (
                "You are a senior code reviewer. Review the following code for:\n"
                "1. Bugs and logical errors\n"
                "2. Security vulnerabilities\n"
                "3. Performance issues\n"
                "4. Code style and best practices\n"
                "5. Specific, actionable improvement suggestions\n\n"
                "Be thorough and constructive."
            ),
        },
        {
            "role": "user",
            "content": (
                f"Language: {req.language}\n"
                f"Context: {req.context}\n\n"
                f"```{req.language}\n{req.code}\n```"
            ),
        },
    ]
    try:
        return await mimo_client.chat_completion(messages=messages)
    except Exception as e:
        logger.error(f"Review error: {e}")
        raise HTTPException(status_code=502, detail=str(e))


@app.get("/api/models")
async def list_models():
    """List available MiMo models."""
    try:
        return await mimo_client.health_check()
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "backend.main:app",
        host=settings.host,
        port=settings.port,
        reload=settings.debug,
    )
