"""OpenAI BYO-Key LLM adapter."""

from __future__ import annotations

import json

from .adapter import LLMConfig, Provider, with_retry


class OpenAIAdapter:
    provider: Provider = "openai"
    enabled: bool = True

    def __init__(self, config: LLMConfig) -> None:
        self.config = config
        self.model = config.model or "gpt-4o-mini"

    def is_available(self) -> bool:
        return bool(self.config.api_key)

    def _client(self):
        import openai

        return openai.OpenAI(
            api_key=self.config.api_key,
            base_url=self.config.base_url,
            timeout=self.config.timeout_ms / 1000.0,
        )

    def extract_claims(self, text: str, max_claims: int = 20) -> list[dict]:
        if not self.is_available():
            return []

        def _call() -> list[dict]:
            client = self._client()
            resp = client.chat.completions.create(
                model=self.model,
                max_tokens=self.config.max_tokens,
                temperature=self.config.temperature,
                messages=[
                    {
                        "role": "user",
                        "content": (
                            f"Extract up to {max_claims} testable data/business metric claims from this text. "
                            "Return ONLY a JSON array of objects with keys: statement, domain, confidence. "
                            f"Text:\n{text[:8000]}"
                        ),
                    }
                ],
            )
            raw = resp.choices[0].message.content or "[]"
            data = json.loads(raw)
            if isinstance(data, list):
                return [{**item, "approval": "draft"} for item in data[:max_claims] if isinstance(item, dict)]
            return []

        return with_retry(_call, [])

    def classify_change(self, prev: str, next_: str) -> dict:
        if not self.is_available():
            return {"type": "wording_only", "confidence": 0.0}

        def _call() -> dict:
            client = self._client()
            resp = client.chat.completions.create(
                model=self.model,
                max_tokens=256,
                temperature=0.0,
                messages=[
                    {
                        "role": "user",
                        "content": (
                            "Classify if this change is wording_only or semantic_change. "
                            "Return JSON {type, confidence}.\n"
                            f"Before: {prev}\nAfter: {next_}"
                        ),
                    }
                ],
            )
            return json.loads(resp.choices[0].message.content or "{}")

        return with_retry(_call, {"type": "wording_only", "confidence": 0.0})

    def explain_contradiction(self, claim: str, artifact_text: str) -> dict:
        return {"explanation": "", "confidence": 0.0}

    def dedup_semantic(self, claims: list[dict]) -> list[dict]:
        return []
