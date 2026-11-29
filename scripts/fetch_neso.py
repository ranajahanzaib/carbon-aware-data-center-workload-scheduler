#!/usr/bin/env python3
"""Acquire observed/forecast GB regional grid profiles from NESO's public API.

The untouched API response is retained alongside a normalized CSV and a
manifest. Each invocation creates a new UTC-stamped directory; it never
replaces the synthetic demo fixture or an earlier acquisition.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

API_URL = "https://api.carbonintensity.org.uk/regional/intensity/{start}/fw48h"
SOURCE = "National Energy System Operator (NESO) Carbon Intensity API"
SOURCE_URL = "https://api.carbonintensity.org.uk/"
LICENSE = "CC BY 4.0"


def next_settlement_start(now: datetime) -> datetime:
    """Return the next UTC half-hour boundary, rounded to minute zero."""
    now = now.astimezone(timezone.utc)
    minute = 0 if now.minute < 30 else 30
    floor = now.replace(minute=minute, second=0, microsecond=0)
    return floor + timedelta(minutes=30)


def normalize(payload: dict[str, Any]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for period in payload.get("data", []):
        for region in period.get("regions", []):
            intensity = region.get("intensity", {}).get("forecast")
            if intensity is None:
                continue
            rows.append(
                {
                    "from_utc": period["from"],
                    "to_utc": period["to"],
                    "region_id": region["regionid"],
                    "region": region["shortname"],
                    "dno_region": region["dnoregion"],
                    "carbon_intensity_gco2e_per_kwh": intensity,
                    "intensity_index": region.get("intensity", {}).get("index", ""),
                    "generation_mix": json.dumps(region.get("generationmix", []), separators=(",", ":")),
                }
            )
    if not rows:
        raise ValueError("NESO response contained no regional forecast values")
    return rows


def fetch(url: str) -> tuple[bytes, datetime]:
    request = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "CarbonShift/0.1 data-acquisition"})
    with urllib.request.urlopen(request, timeout=30) as response:
        body = response.read()
        retrieved = datetime.now(timezone.utc)
    return body, retrieved


def acquire(output_root: Path, now: datetime | None = None) -> Path:
    start = next_settlement_start(now or datetime.now(timezone.utc))
    start_text = start.strftime("%Y-%m-%dT%H:%MZ")
    url = API_URL.format(start=start_text)
    body, retrieved = fetch(url)
    payload = json.loads(body)
    rows = normalize(payload)
    stamp = retrieved.strftime("%Y%m%dT%H%M%SZ")
    target = output_root / f"neso_gb_{stamp}"
    target.mkdir(parents=True, exist_ok=False)
    raw_path = target / "response.json"
    csv_path = target / "regional_profiles.csv"
    raw_path.write_bytes(body)
    with csv_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    manifest = {
        "dataset": "NESO GB regional carbon intensity forecast",
        "source": SOURCE,
        "source_url": SOURCE_URL,
        "endpoint": url,
        "retrieved_at_utc": retrieved.isoformat().replace("+00:00", "Z"),
        "forecast_start_utc": payload.get("data", [{}])[0].get("from"),
        "license": LICENSE,
        "geography": "Great Britain regional balancing areas (NESO region IDs)",
        "temporal_resolution": "30 minutes",
        "time_zone": "UTC",
        "measure": "forecast carbon intensity, gCO2e/kWh; API methodology includes electricity generation and specified system losses/imports",
        "row_count": len(rows),
        "regions": sorted({row["region_id"] for row in rows}),
        "raw_response_sha256": hashlib.sha256(body).hexdigest(),
        "files": {"raw": raw_path.name, "normalized": csv_path.name},
        "limitations": [
            "Forecast data; this acquisition does not treat forecasts as observed actual values.",
            "Covers Great Britain only and does not provide water or broader life-cycle impact indicators.",
            "Use the raw response and manifest to reproduce transformations and attribution.",
        ],
    }
    (target / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return target


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=Path("data/raw"), help="root for immutable timestamped acquisitions")
    args = parser.parse_args()
    try:
        destination = acquire(args.output_dir)
    except (OSError, urllib.error.URLError, json.JSONDecodeError, ValueError) as exc:
        parser.error(f"NESO acquisition failed: {exc}")
    print(destination)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
