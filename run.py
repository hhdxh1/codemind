#!/usr/bin/env python3
"""
CodeMind — Development Server Runner

Quick start:
    pip install -r requirements.txt
    python run.py

For production, use:
    uvicorn backend.main:app --host 0.0.0.0 --port 8000
"""

import uvicorn

if __name__ == "__main__":
    uvicorn.run(
        "backend.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info",
    )
