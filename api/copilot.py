"""Optional LLM-backed copilot adapter. Only activates if ANTHROPIC_API_KEY or OPENAI_API_KEY is set."""
import json
import os
from http.server import BaseHTTPRequestHandler


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if not (os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("OPENAI_API_KEY")):
            self._respond(501, {
                "error": "LLM adapter not configured",
                "hint": "Set ANTHROPIC_API_KEY or OPENAI_API_KEY in Vercel env vars to enable. "
                        "Until then, ALTNEX Co-Pilot runs client-side (rule-based, no key needed).",
            })
            return

        # TODO: implement tool-calling loop once a key is provisioned.
        # Expected flow:
        #   1. Read { query, store } from request body
        #   2. Build system prompt with store snapshot as context
        #   3. Call Claude/OpenAI with the query
        #   4. Return { title, body, copyText? } in the same shape as lib/copilot.ts
        self._respond(501, {"error": "LLM path not implemented yet"})

    def _respond(self, code: int, payload: dict):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)