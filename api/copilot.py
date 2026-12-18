"""LLM Co-Pilot adapter with BYOK (bring-your-own-key). Falls back gracefully; client also has rule-based fallback."""
import json
import os
import re
import urllib.request
import urllib.error
from http.server import BaseHTTPRequestHandler


def strip_fences(text: str) -> str:
    t = text.strip()
    if t.startswith("```"):
        t = re.sub(r"^```[a-zA-Z]*\s*", "", t)
        t = re.sub(r"\s*```$", "", t)
    return t.strip()


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length) or b"{}")
            query = (body.get("query") or "").strip()
            store = body.get("store") or {}

            provider = (
                self.headers.get("X-LLM-Provider")
                or body.get("provider")
                or os.environ.get("LLM_PROVIDER")
                or ""
            ).strip().lower()

            api_key = (
                self.headers.get("X-LLM-Key")
                or body.get("api_key")
                or ""
            ).strip()

            if not api_key:
                if os.environ.get("ANTHROPIC_API_KEY"):
                    provider = provider or "anthropic"
                    api_key = os.environ.get("ANTHROPIC_API_KEY")
                elif os.environ.get("OPENAI_API_KEY"):
                    provider = provider or "openai"
                    api_key = os.environ.get("OPENAI_API_KEY")

            if not api_key or provider not in ("anthropic", "openai"):
                self._respond(501, {
                    "error": "No LLM key configured",
                    "hint": "Add your own Anthropic/OpenAI key in ALTNEX Settings, or use rule-based Co-Pilot (works with no key).",
                })
                return

            model = (
                self.headers.get("X-LLM-Model")
                or body.get("model")
                or ""
            ).strip()
            if not model:
                model = "claude-sonnet-4-5" if provider == "anthropic" else "gpt-4o-mini"

            system_prompt = (
                "You are ALTNEX Co-Pilot, an assistant for UK FTTP telecom project delivery managers. "
                "Use the provided ALTNEX dashboard store JSON to answer accurately. "
                "Return STRICT JSON only, no markdown fences: "
                '{"title": "short title with emoji", "body": "answer text in markdown", "copyText": "optional plain text to copy"}'
            )
            user_content = (
                f"Question: {query}\n\n"
                f"Current ALTNEX store JSON:\n{json.dumps(store, ensure_ascii=False)}"
            )

            if provider == "anthropic":
                req_body = {
                    "model": model,
                    "max_tokens": 1200,
                    "system": system_prompt,
                    "messages": [{"role": "user", "content": user_content}],
                }
                req = urllib.request.Request(
                    "https://api.anthropic.com/v1/messages",
                    data=json.dumps(req_body).encode("utf-8"),
                    headers={
                        "Content-Type": "application/json",
                        "x-api-key": api_key,
                        "anthropic-version": "2023-06-01",
                    },
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=25) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                text = "".join(
                    block.get("text", "")
                    for block in data.get("content", [])
                    if block.get("type") == "text"
                )
            else:
                req_body = {
                    "model": model,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_content},
                    ],
                }
                req = urllib.request.Request(
                    "https://api.openai.com/v1/chat/completions",
                    data=json.dumps(req_body).encode("utf-8"),
                    headers={
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {api_key}",
                    },
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=25) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                text = data["choices"][0]["message"]["content"]

            cleaned = strip_fences(text)
            try:
                parsed = json.loads(cleaned)
                title = parsed.get("title") or "🤖 Co-Pilot"
                answer_body = parsed.get("body") or cleaned
                copy_text = parsed.get("copyText")
            except Exception:
                title = "🤖 Co-Pilot"
                answer_body = cleaned
                copy_text = None

            out = {"title": title, "body": answer_body}
            if copy_text:
                out["copyText"] = copy_text
            self._respond(200, out)
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", errors="ignore")[:500]
            self._respond(502, {"error": f"Provider error {e.code}: {detail}"})
        except Exception as e:
            self._respond(400, {"error": str(e), "type": type(e).__name__})

    def _respond(self, code: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)