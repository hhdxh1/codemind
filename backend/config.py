"""
CodeMind — Configuration Module

Manages environment variables and API configuration
for the MiMo API integration.
"""

import os
from dataclasses import dataclass, field
from typing import Optional


@dataclass
class Settings:
    """Application settings loaded from environment variables."""

    # MiMo API Configuration
    mimo_api_key: Optional[str] = field(
        default_factory=lambda: os.getenv("MIMO_API_KEY", "")
    )
    mimo_api_base: str = field(
        default_factory=lambda: os.getenv(
            "MIMO_API_BASE", "https://api.xiaomimimo.com/v1"
        )
    )
    mimo_model: str = field(
        default_factory=lambda: os.getenv(
            "MIMO_MODEL", "MiMo-V2.5-Pro"
        )
    )

    # Server Configuration
    host: str = field(
        default_factory=lambda: os.getenv("HOST", "0.0.0.0")
    )
    port: int = field(
        default_factory=lambda: int(os.getenv("PORT", "8000"))
    )
    debug: bool = field(
        default_factory=lambda: os.getenv("DEBUG", "false").lower() == "true"
    )

    # Application
    app_name: str = "CodeMind"
    app_version: str = "1.0.0"
    app_description: str = "AI-Powered Programming Assistant powered by Xiaomi MiMo"

    @property
    def is_configured(self) -> bool:
        """Check if the MiMo API key is configured."""
        return bool(self.mimo_api_key)


# Global settings instance
settings = Settings()
