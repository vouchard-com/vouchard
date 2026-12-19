"""Ollama local LLM adapter."""

from __future__ import annotations

import json

import httpx

from .adapter import LLMConfig, Provider, with_retry


class OllamaAdapter:
    provider: Provider = "ollama"
    enabled: bool = True

    def __init__(self, config: LLMConfig) -> None:
        self.config = config
        self.model = config.model or "llama3.1"
        self.base_url = (config.base_url or "http://localhost:11434").rstrip("/")

    def is_available(self) -> bool:
        try:
            r = httpx.get(f"{self.base_url}/api/tags", timeout=2.0)
            return r.status_code == 200
        except Exception:
            return False

    def extract_claims(self, text: str, max_claims: int = 20) -> list[dict]:
        def _call() -> list[dict]:
            r = httpx.post(
                f"{self.base_url}/api/generate",
                json={
                    "model": self.model,
                    "prompt": (
                        f"Extract up to {max_claims} testable data claims as JSON array "
                        f"[{{statement, domain, confidence}}]. Text:\n{text[:8000]}"
                    ),
                    "stream": False,
                    "format": "json",
                },
                timeout=self.config.timeout_ms / 1000.0,
            )
            r.raise_for_status()
            data = json.loads(r.json().get("response", "[]"))
            if isinstance(data, list):
                return [{**item, "approval": "draft"} for item in data[:max_claims] if isinstance(item, dict)]
            return []

        return with_retry(_call, [])

    def classify_change(self, prev: str, next_: str) -> dict:
        return {"type": "wording_only", "confidence": 0.0}

    def explain_contradiction(self, claim: str, artifact_text: str) -> dict:
        return {"explanation": "", "confidence": 0.0}

    def dedup_semantic(self, claims: list[dict]) -> list[dict]:
        return []
