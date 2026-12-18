"""DfT Street Manager adapter with BYOK (bring-your-own-key).
Users paste their own credentials in ALTNEX Settings; CSV import remains the fallback.
Note: exact DfT auth/endpoints vary by partner onboarding; base URL and key/secret are configurable."""
import base64
import json
import os
import urllib.parse
import urllib.request
import urllib.error
from http.server import BaseHTTPRequestHandler


DEFAULT_BASE = "https://api.sandbox.streetmanager.dft.gov.uk/streetmanager"


def normalize_permit(raw: dict) -> dict:
    return {
        "permit_reference": raw.get("permitReferenceNumber")
            or raw.get("permit_reference")
            or raw.get("permitRef")
            or raw.get("id")
            or "",
        "usrn": str(raw.get("usrn") or raw.get("streetUsrn") or ""),
        "highway_authority": raw.get("highwayAuthority")
            or raw.get("highway_authority")
            or raw.get("highwayAuthorityName")
            or "",
        "street_name": raw.get("streetName") or raw.get("street_name") or "",
        "road_category": int(raw.get("roadCategory") or raw.get("road_category") or 3),
        "traffic_management_type": raw.get("trafficManagementType")
            or raw.get("traffic_management_type")
            or "",
        "proposed_start_date": (raw.get("proposedStartDate") or raw.get("proposed_start_date") or "")[:10],
        "proposed_end_date": (raw.get("proposedEndDate") or raw.get("proposed_end_date") or "")[:10],
        "work_status": raw.get("workStatus") or raw.get("work_status") or "",
        "a55_blockage_ref": raw.get("a55Reference") or raw.get("a55_blockage_ref") or None,
        "eastings": raw.get("eastings") or raw.get("easting"),
        "northings": raw.get("northings") or raw.get("northing"),
    }


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length) or b"{}")

            key = (
                self.headers.get("X-Street-Manager-Key")
                or body.get("key")
                or os.environ.get("STREET_MANAGER_API_KEY")
                or ""
            ).strip()
            secret = (
                self.headers.get("X-Street-Manager-Secret")
                or body.get("secret")
                or os.environ.get("STREET_MANAGER_API_SECRET")
                or ""
            ).strip()
            base = (
                body.get("base_url")
                or self.headers.get("X-Street-Manager-Base-Url")
                or os.environ.get("STREET_MANAGER_BASE_URL")
                or DEFAULT_BASE
            ).strip().rstrip("/")

            action = (body.get("action") or "test").strip().lower()

            if not key:
                self._respond(501, {
                    "error": "No Street Manager key provided",
                    "hint": "Enter your own DfT Street Manager key in ALTNEX Settings, or upload a CSV on the Permits page.",
                })
                return

            headers = {"Accept": "application/json"}
            if secret:
                token = base64.b64encode(f"{key}:{secret}".encode("utf-8")).decode("ascii")
                headers["Authorization"] = f"Basic {token}"
            else:
                headers["Authorization"] = f"Bearer {key}"

            params = {}
            if body.get("usrn"):
                params["usrn"] = str(body["usrn"]).strip()
            if body.get("start_date"):
                params["startDate"] = body["start_date"]
            if body.get("end_date"):
                params["endDate"] = body["end_date"]

            if action == "test":
                params["limit"] = "1"
                path = "/v6/permits"
            elif action == "fetch_permits":
                params["limit"] = str(body.get("limit") or 100)
                path = "/v6/permits"
            else:
                self._respond(400, {"error": f"Unknown action {action!r}"})
                return

            url = f"{base}{path}"
            if params:
                url += "?" + urllib.parse.urlencode(params)

            req = urllib.request.Request(url, headers=headers, method="GET")
            try:
                with urllib.request.urlopen(req, timeout=25) as resp:
                    raw = resp.read().decode("utf-8", errors="ignore")
                    status = resp.status
            except urllib.error.HTTPError as e:
                detail = e.read().decode("utf-8", errors="ignore")[:500]
                self._respond(e.code, {
                    "error": f"Street Manager returned HTTP {e.code}",
                    "detail": detail,
                    "hint": "Check whether your credentials expect Basic vs Bearer auth and whether the Base URL is sandbox or production.",
                })
                return

            if action == "test":
                self._respond(200, {"message": f"Street Manager reachable (HTTP {status}) — credentials accepted ✓"})
                return

            try:
                payload = json.loads(raw)
            except Exception:
                self._respond(502, {"error": "Non-JSON response from Street Manager", "raw": raw[:500]})
                return

            items = []
            if isinstance(payload, list):
                items = payload
            elif isinstance(payload, dict):
                for k in ("permits", "data", "items", "results"):
                    if isinstance(payload.get(k), list):
                        items = payload[k]
                        break
                if not items and payload.get("permitReferenceNumber"):
                    items = [payload]

            permits = [normalize_permit(x) for x in items if isinstance(x, dict)]
            permits = [p for p in permits if p["permit_reference"]]
            self._respond(200, {"permits": permits, "count": len(permits)})

        except Exception as e:
            self._respond(400, {"error": str(e), "type": type(e).__name__})

    def _respond(self, code: int, payload: dict):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)