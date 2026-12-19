"""LLMAdapter protocol, NullAdapter, and factory."""

from __future__ import annotations

import os
import time
from dataclasses import dataclass
from typing import Callable, Literal, Protocol, TypeVar

Provider = Literal["anthropic", "openai", "ollama", "custom"]

EXTRACT_PROMPT_VERSION = "extract.v1"
CLASSIFY_PROMPT_VERSION = "classify.v1"

T = TypeVar("T")


@dataclass
class LLMConfig:
    provider: Provider
    api_key: str | None = None
    base_url: str | None = None
    model: str | None = None
    max_tokens: int = 1024
    timeout_ms: int = 20000
    temperature: float = 0.0


class LLMAdapter(Protocol):
    provider: Provider
    enabled: bool
    model: str

    def extract_claims(self, text: str, max_claims: int = 20) -> list[dict]: ...
    def classify_change(self, prev: str, next_: str) -> dict: ...
    def explain_contradiction(self, claim: str, artifact_text: str) -> dict: ...
    def dedup_semantic(self, claims: list[dict]) -> list[dict]: ...
    def is_available(self) -> bool: ...


class NullAdapter:
    provider: Provider = "custom"
    enabled: bool = False
    model: str = "none"

    def extract_claims(self, text: str, max_claims: int = 20) -> list[dict]:
        return []

    def classify_change(self, prev: str, next_: str) -> dict:
        return {"type": "wording_only", "confidence": 0.0}

    def explain_contradiction(self, claim: str, artifact_text: str) -> dict:
        return {"explanation": "", "confidence": 0.0}

    def dedup_semantic(self, claims: list[dict]) -> list[dict]:
        return []

    def is_available(self) -> bool:
        return False


def with_retry(fn: Callable[[], T], fallback: T) -> T:
    """Execute an LLM call with one 1s retry; never raises."""
    for attempt in range(2):
        try:
            return fn()
        except Exception:
            if attempt == 0:
                time.sleep(1.0)
    return fallback


def create_adapter(config: LLMConfig | None = None) -> LLMAdapter:
    if not config:
        return NullAdapter()
    if config.provider == "anthropic":
        from .anthropic_adapter import AnthropicAdapter

        return AnthropicAdapter(config)
    if config.provider == "openai":
        from .openai_adapter import OpenAIAdapter

        return OpenAIAdapter(config)
    if config.provider == "ollama":
        from .ollama_adapter import OllamaAdapter

        return OllamaAdapter(config)
    if config.provider == "custom" and config.base_url:
        from .openai_adapter import OpenAIAdapter

        return OpenAIAdapter(config)
    return NullAdapter()


def config_from_env() -> LLMConfig | None:
    provider = os.environ.get("VOUCHARD_LLM_PROVIDER", "").strip().lower()
    if provider == "openai-compatible":
        provider = "custom"
    if provider not in ("anthropic", "openai", "ollama", "custom"):
        return None
    api_key = os.environ.get("VOUCHARD_LLM_KEY") or None
    model = os.environ.get("VOUCHARD_LLM_MODEL") or None
    base_url = os.environ.get("VOUCHARD_LLM_BASE_URL") or None
    if provider in ("anthropic", "openai") and not api_key:
        return None
    if provider == "custom" and not base_url:
        return None
    return LLMConfig(
        provider=provider,  # type: ignore[arg-type]
        api_key=api_key,
        model=model,
        base_url=base_url,
    )
