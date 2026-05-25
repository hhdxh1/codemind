"""
CodeMind — MiMo API Client

Handles communication with the Xiaomi MiMo API,
providing both standard and streaming responses.
"""

import json
from typing import AsyncGenerator, Optional

import httpx

from .config import settings


class MiMoClient:
    """
    Client for the Xiaomi MiMo API.

    Supports both synchronous completion and streaming responses
    for real-time code generation.
    """

    def __init__(self):
        self.api_key = settings.mimo_api_key
        self.api_base = settings.mimo_api_base.rstrip("/")
        self.model = settings.mimo_model
        self._headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

    async def chat_completion(
        self,
        messages: list[dict],
        temperature: float = 0.7,
        max_tokens: int = 4096,
        stream: bool = False,
    ) -> dict:
        """
        Send a chat completion request to the MiMo API.

        Args:
            messages: List of message dicts with 'role' and 'content'.
            temperature: Sampling temperature (0.0 - 2.0).
            max_tokens: Maximum tokens in the response.
            stream: Whether to use streaming.

        Returns:
            The API response as a dictionary.
        """
        if not self.api_key:
            return {
                "error": "API key not configured",
                "message": (
                    "Please set your MIMO_API_KEY environment variable. "
                    "Get yours at https://100t.xiaomimimo.com"
                ),
            }

        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": stream,
        }

        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                f"{self.api_base}/chat/completions",
                headers=self._headers,
                json=payload,
            )
            response.raise_for_status()
            return response.json()

    async def chat_completion_stream(
        self,
        messages: list[dict],
        temperature: float = 0.7,
        max_tokens: int = 4096,
    ) -> AsyncGenerator[str, None]:
        """
        Stream chat completion responses from the MiMo API.

        Yields:
            JSON-encoded delta content strings.
        """
        if not self.api_key:
            yield json.dumps({
                "type": "error",
                "content": (
                    "API key not configured. "
                    "Please set your MIMO_API_KEY environment variable."
                ),
            })
            return

        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": True,
        }

        async with httpx.AsyncClient(timeout=300.0) as client:
            async with client.stream(
                "POST",
                f"{self.api_base}/chat/completions",
                headers=self._headers,
                json=payload,
            ) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if line.startswith("data: "):
                        data = line[6:].strip()
                        if data == "[DONE]":
                            break
                        try:
                            chunk = json.loads(data)
                            delta = (
                                chunk.get("choices", [{}])[0]
                                .get("delta", {})
                                .get("content", "")
                            )
                            if delta:
                                yield json.dumps({
                                    "type": "delta",
                                    "content": delta,
                                })
                        except json.JSONDecodeError:
                            continue

    async def health_check(self) -> dict:
        """Check if the MiMo API is reachable."""
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(
                    f"{self.api_base}/models",
                    headers=self._headers,
                )
                return {
                    "status": "ok" if response.is_success else "error",
                    "status_code": response.status_code,
                }
        except Exception as e:
            return {"status": "error", "message": str(e)}


# Global client instance
mimo_client = MiMoClient()
