import math
import time
from datetime import datetime, timezone
from typing import Any

from pyais import decode
from pyais.exceptions import AISBaseException


INTERNET_POSITION_TYPES = {
    "PositionReport",
    "StandardClassBPositionReport",
    "ExtendedClassBPositionReport",
    "LongRangeAisBroadcastMessage",
    "StandardSearchAndRescueAircraftReport",
    "BaseStationReport",
    "AidsToNavigationReport",
}
INTERNET_STATIC_TYPES = {"ShipStaticData", "StaticDataReport"}
# Open Waters requires source-specific reuse checks. These two feeds do not
# currently allow MyNavApp to redistribute raw positions through its API.
OPENWATERS_EXCLUDED_SOURCES = {"aishub", "aisstream"}


class LocalAISDecoder:
    def __init__(self) -> None:
        self._fragments: dict[tuple[str, str], dict[str, Any]] = {}

    def decode_line(self, line: str) -> dict[str, Any] | None:
        if not line.startswith(("!AIVDM,", "!AIVDO,")):
            return None
        fields = line.split("*", 1)[0].split(",")
        if len(fields) < 7:
            return None
        try:
            total = int(fields[1])
            fragment_number = int(fields[2])
        except ValueError:
            return None
        if total < 1 or total > 9 or fragment_number < 1 or fragment_number > total:
            return None
        sequence_id, channel = fields[3], fields[4]
        key = (sequence_id, channel) if sequence_id else ("", channel)
        if fragment_number == 1:
            self._fragments[key] = {"total": total, "parts": {1: line}, "receivedAt": time.monotonic()}
        else:
            pending = self._fragments.get(key)
            if pending is None or pending["total"] != total:
                return None
            pending["parts"][fragment_number] = line
        pending = self._fragments.get(key)
        self._expire_fragments()
        if pending is None or len(pending["parts"]) != total:
            return None
        self._fragments.pop(key, None)
        try:
            message = decode(*(pending["parts"][index] for index in range(1, total + 1)),
                             error_if_checksum_invalid=True).asdict()
        except (AISBaseException, ValueError, TypeError, KeyError):
            return None
        return _target_update(message, "local")

    def _expire_fragments(self) -> None:
        timeout = time.monotonic() - 15
        self._fragments = {
            key: value for key, value in self._fragments.items()
            if value["receivedAt"] >= timeout
        }


def parse_internet_message(value: Any) -> dict[str, Any] | None:
    """Normalize one Open Waters AIS /v1 event for the shared target store."""
    if not isinstance(value, dict) or value.get("type") != "event":
        return None
    upstream_source = value.get("source")
    if isinstance(upstream_source, str) and upstream_source.split(":", 1)[0] in OPENWATERS_EXCLUDED_SOURCES:
        return None
    message_type = value.get("msg_type")
    if message_type not in INTERNET_POSITION_TYPES | INTERNET_STATIC_TYPES:
        return None
    payload = value.get("message")
    if not isinstance(payload, dict) or payload.get("Valid") is False:
        return None
    merged = {**payload, **value}
    update = _target_update(merged, "internet")
    if update is None:
        return None
    if message_type not in INTERNET_STATIC_TYPES and "latitude" not in update:
        return None
    event_time = _timestamp_ms(value.get("time"))
    if event_time is not None:
        update["updatedAt"] = event_time
    if "latitude" in update:
        position_at = _timestamp_ms(value.get("position_at")) or event_time
        if position_at is not None:
            update["positionAt"] = position_at
    for key, field in (
        ("upstreamSource", "source"),
        ("license", "license"),
        ("attribution", "attribution"),
    ):
        field_value = value.get(field)
        if isinstance(field_value, str) and field_value.strip():
            update[key] = field_value.strip()
    return update


def _timestamp_ms(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        if not math.isfinite(value):
            return None
        if value > 1_000_000_000_000:
            return int(value)
        return int(value * 1000)
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return int(parsed.timestamp() * 1000)


def _target_update(message: dict[str, Any], source: str) -> dict[str, Any] | None:
    mmsi = message.get("mmsi", message.get("MMSI", message.get("UserID")))
    if mmsi is None:
        return None
    mmsi = str(mmsi)
    if len(mmsi) != 9 or not mmsi.isdecimal():
        return None
    position = message.get("lat", message.get("Latitude"))
    longitude = message.get("lon", message.get("Longitude"))
    if not _valid_coordinate(position, -90, 90) or not _valid_coordinate(longitude, -180, 180):
        position = longitude = None
    sog = _finite_number(message.get("sog", message.get("Sog", message.get("speed"))))
    if sog is not None and not 0 <= sog < 102.3:
        sog = None
    cog = _finite_number(message.get("cog", message.get("Cog", message.get("course"))))
    if cog is not None and not 0 <= cog < 360:
        cog = None
    heading = _finite_number(message.get("heading", message.get("TrueHeading")))
    status = _finite_number(message.get("status", message.get("NavigationalStatus")))
    name = message.get("shipname") or message.get("ShipName") or message.get("Name")
    if not name:
        for report_key in ("ReportA", "ReportB"):
            report = message.get(report_key)
            if isinstance(report, dict):
                name = report.get("Name") or report.get("ShipName")
                if name:
                    break
    if isinstance(name, str):
        name = name.strip().rstrip("@").strip() or None
    else:
        name = None
    update = {
        "mmsi": mmsi,
        "updatedAt": int(time.time() * 1000),
        "source": source,
    }
    if name:
        update["name"] = name
    if position is not None and longitude is not None:
        update["latitude"] = float(position)
        update["longitude"] = float(longitude)
    for key, field in (
        ("sog", sog),
        ("cog", cog),
        ("heading", heading if heading is not None and heading < 360 else None),
        ("navigationalStatus", status),
    ):
        if field is not None:
            update[key] = field
    return update


def _valid_coordinate(value: Any, minimum: float, maximum: float) -> bool:
    number = _finite_number(value)
    return number is not None and minimum <= number <= maximum


def _finite_number(value: Any) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return None
    return float(value)
