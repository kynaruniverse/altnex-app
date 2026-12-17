"""DfT Street Manager Open Data API adapter — stub until partner credentials are provisioned."""
import json
import os
from http.server import BaseHTTPRequestHandler


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        api_key = os.environ.get("STREET_MANAGER_API_KEY")
        api_secret = os.environ.get("STREET_MANAGER_API_SECRET")

        if not api_key or not api_secret:
            self._respond(501, {
                "error": "Street Manager API not configured",
                "hint": "Add STREET_MANAGER_API_KEY and STREET_MANAGER_API_SECRET to Vercel env vars. "
                        "Requires DfT Street Manager Insights / Open Data partner onboarding. "
                        "Until then, use CSV import on the Permits page.",
                "docs": "https://www.gov.uk/government/publications/street-manager-api-and-integration",
            })
            return

        # TODO: implement live fetch once credentials are provisioned
        # Endpoint: https://api.streetmanager.dft.gov.uk/streetmanager/v6/...
        # Flow: POST /auth (key+secret) → bearer token → GET /permits?usrn=...&from=...&to=...
        self._respond(501, {
            "error": "Live API integration pending implementation",
            "hint": "Stub ready — see TODO in api/street-manager.py",
        })

    def _respond(self, code: int, payload: dict):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)