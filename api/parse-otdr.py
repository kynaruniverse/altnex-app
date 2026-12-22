"""SR-4731 .sor OTDR trace parser. Vercel Python serverless function.

Defaults per client spec section 3.10 Optical Budget (Liam, 22 Dec 2026):
  Splice Loss: 0.30 dB
  Mated Connector Loss: 0.50 dB
  1:8 Splitter Loss: 11.0 dB
  Cable Loss per Km: 0.25 dB/km
  Available optical budget: 23.0 dB between AC-ODF and FDJ (main light feed to node/agg)
Thresholds can be overridden per request via body["thresholds"].
"""
import base64
import json
import struct
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler

SPLICE_LOSS_MAX_DB = 0.30
CONNECTOR_LOSS_MAX_DB = 0.50
SPLITTER_LOSS_MAX_DB = 11.0
CABLE_LOSS_MAX_DB_KM = 0.25
BUDGET_MAX_DB = 23.0
REFLECTION_MIN_DB = 50.0

BLOCK_NAMES = {
    b"Ma": "Map", b"Ge": "GenParams", b"Su": "SupParams",
    b"Fx": "FxdParams", b"Ke": "KeyEvents", b"Da": "DataPts",
    b"Ln": "LnkParams", b"Ck": "Cksum",
}
EVENT_TYPES = {
    0: "REFLECTIVE", 1: "NON_REFLECTIVE", 2: "MULTIPLE",
    3: "END_OF_FIBER", 4: "CONTINUOUS",
}


def _load_thresholds(raw):
    t = {
        "splice_max_db": SPLICE_LOSS_MAX_DB,
        "connector_max_db": CONNECTOR_LOSS_MAX_DB,
        "splitter_max_db": SPLITTER_LOSS_MAX_DB,
        "cable_loss_max_db_km": CABLE_LOSS_MAX_DB_KM,
        "budget_max_db": BUDGET_MAX_DB,
    }
    if isinstance(raw, dict):
        for k in list(t.keys()):
            v = raw.get(k)
            if v is None:
                v = raw.get(k.replace("_max_db", "MaxDb").replace("_", ""))
            if isinstance(v, (int, float)):
                t[k] = float(v)
    return t


def parse_blocks(data: bytes) -> dict:
    if len(data) < 6:
        raise ValueError("File too short")
    if data[0:2] != b"Ma":
        raise ValueError(f"Invalid magic {data[0:2]!r}; not a .sor file")
    blocks, offset = {}, 0
    while offset < len(data) - 5:
        block_id = data[offset:offset + 2]
        size = struct.unpack(">I", data[offset + 2:offset + 6])[0]
        end = offset + 6 + size
        if end > len(data) or end <= offset + 6:
            end = offset + size
            if end > len(data) or end <= offset + 6:
                break
        blocks[BLOCK_NAMES.get(block_id, block_id.hex())] = data[offset + 6:end]
        offset = end
    return blocks


def parse_fxd(block: bytes) -> dict:
    if len(block) < 20:
        return {}
    wl_raw = struct.unpack(">H", block[0:2])[0]
    wavelength_nm = wl_raw / 10.0 if wl_raw >= 10000 else float(wl_raw)
    return {
        "wavelength_nm": wavelength_nm,
        "pulse_width_ns": struct.unpack(">H", block[2:4])[0],
        "acquisition_range_m": round(struct.unpack(">f", block[4:8])[0], 2),
        "acquisition_time_s": round(struct.unpack(">f", block[8:12])[0], 3),
        "num_data_points": struct.unpack(">I", block[12:16])[0],
        "group_index": round(struct.unpack(">f", block[16:20])[0], 5),
    }


def parse_events(block: bytes) -> list:
    if len(block) < 4:
        return []
    n = struct.unpack(">I", block[0:4])[0]
    events, offset = [], 4
    for _ in range(n):
        if offset + 16 > len(block):
            break
        etype_id = struct.unpack(">H", block[offset + 2:offset + 4])[0]
        dist_f, loss_f, refl_f = struct.unpack(">fff", block[offset + 4:offset + 16])
        dist_i = struct.unpack(">i", block[offset + 4:offset + 8])[0] / 1000.0
        loss_i = struct.unpack(">i", block[offset + 8:offset + 12])[0] / 1000.0
        refl_i = struct.unpack(">i", block[offset + 12:offset + 16])[0] / 1000.0
        use_float = (0 < dist_f < 1_000_000) and (-10 < loss_f < 20)
        d, l, r = (dist_f, loss_f, refl_f) if use_float else (dist_i, loss_i, refl_i)
        events.append({
            "event_number": struct.unpack(">H", block[offset:offset + 2])[0],
            "event_type": EVENT_TYPES.get(etype_id, f"UNKNOWN({etype_id})"),
            "distance_m": round(d, 2),
            "splice_loss_db": round(l, 4),
            "reflection_db": round(r, 2),
            "_interpretation": "float32" if use_float else "int32/1000",
        })
        offset += 16
    return events


def apply_compliance(events: list, total_length_m: float, thresholds: dict) -> dict:
    failures, warnings = [], []
    splice_max = thresholds["splice_max_db"]
    connector_max = thresholds["connector_max_db"]
    splitter_max = thresholds["splitter_max_db"]
    budget_max = thresholds["budget_max_db"]

    for ev in events:
        et, loss, refl = ev["event_type"], ev["splice_loss_db"], ev["reflection_db"]
        if "SPLITTER" in et:
            if loss > splitter_max:
                ev["status"] = "FAIL"
                failures.append({"event_number": ev["event_number"],
                                 "reason": f"Splitter loss {loss:.3f} dB exceeds {splitter_max} dB"})
            else:
                ev["status"] = "PASS"
        elif et == "NON_REFLECTIVE":
            if splitter_max - 1.0 <= loss <= splitter_max + 1.0:
                # High-loss non-reflective event in splitter band (1:8 splitter ~11 dB)
                if loss > splitter_max:
                    ev["status"] = "FAIL"
                    failures.append({"event_number": ev["event_number"],
                                     "reason": f"Splitter loss {loss:.3f} dB exceeds {splitter_max} dB"})
                else:
                    ev["status"] = "PASS"
                    ev["_role"] = "splitter"
            elif loss > splice_max:
                ev["status"] = "FAIL"
                failures.append({"event_number": ev["event_number"],
                                 "reason": f"Fusion splice loss {loss:.3f} dB exceeds {splice_max} dB"})
            else:
                ev["status"] = "PASS"
        elif et == "REFLECTIVE":
            if loss > connector_max:
                ev["status"] = "FAIL"
                failures.append({"event_number": ev["event_number"],
                                 "reason": f"Connector loss {loss:.3f} dB exceeds {connector_max} dB"})
            else:
                ev["status"] = "PASS"
            if abs(refl) < REFLECTION_MIN_DB:
                warnings.append({"event_number": ev["event_number"],
                                 "reason": f"Return loss {abs(refl):.1f} dB below {REFLECTION_MIN_DB} dB"})
        elif et == "END_OF_FIBER":
            ev["status"] = "PASS"
        else:
            ev["status"] = "INFO"

    total_loss = round(sum(e["splice_loss_db"] for e in events if e["status"] != "INFO"), 4)
    within_budget = total_loss <= budget_max
    if not within_budget:
        failures.append({"event_number": 0,
                         "reason": f"Total optical loss {total_loss:.3f} dB exceeds available budget {budget_max} dB"})
    budget = {
        "max_loss_db": budget_max,
        "actual_loss_db": total_loss,
        "remaining_db": round(budget_max - total_loss, 3),
        "within_budget": within_budget,
        "cable_length_km": round(total_length_m / 1000.0, 3),
    }
    return {
        "passed": len(failures) == 0,
        "failures": failures,
        "warnings": warnings,
        "total_event_loss_db": total_loss,
        "budget": budget,
    }


def parse_sor(data: bytes, thresholds: dict) -> dict:
    blocks = parse_blocks(data)
    if "FxdParams" not in blocks and "KeyEvents" not in blocks:
        raise ValueError(
            f"No recognizable OTDR blocks found (saw: {', '.join(blocks.keys()) or 'none'}). "
            "File may not be valid SR-4731, or the block-size convention differs from what we handle."
        )
    fxd = parse_fxd(blocks.get("FxdParams", b""))
    events = parse_events(blocks.get("KeyEvents", b""))
    total_length = events[-1]["distance_m"] if events else 0
    compliance = apply_compliance(events, total_length, thresholds)
    avg_atten = (compliance["total_event_loss_db"] / (total_length / 1000.0)) if total_length else 0
    return {
        "parsed_at": datetime.now(timezone.utc).isoformat(),
        "header": {
            "wavelength_nm": fxd.get("wavelength_nm"),
            "pulse_width_ns": fxd.get("pulse_width_ns"),
            "fiber_type": "G.652.D",
            "total_length_m": total_length,
            "num_data_points": fxd.get("num_data_points"),
            "group_index": fxd.get("group_index"),
        },
        "optical_summary": {
            "total_loss_db": compliance["total_event_loss_db"],
            "avg_attenuation_db_km": round(avg_atten, 3),
            "pass_fail_status": "PASS" if compliance["passed"] else "FAIL",
        },
        "events": events,
        "verdict": compliance,
        "budget": compliance["budget"],
        "thresholds_used": thresholds,
        "blocks_found": list(blocks.keys()),
    }


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length))
            b64 = body.get("file_base64", "")
            if not b64:
                raise ValueError("Missing file_base64")
            thresholds = _load_thresholds(body.get("thresholds"))
            result = parse_sor(base64.b64decode(b64), thresholds)
            result["file_name"] = body.get("file_name", "unknown.sor")
            self._respond(200, result)
        except Exception as e:
            self._respond(400, {"error": str(e), "type": type(e).__name__})

    def _respond(self, code, payload):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)