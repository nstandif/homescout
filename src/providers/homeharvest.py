#!/usr/bin/env python3
"""Thin CLI wrapper around HomeHarvest for home-scout."""

import argparse
import json
import math
import os
import sys


def clean_value(val):
    if val is None:
        return None
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    if hasattr(val, "item"):
        try:
            return clean_value(val.item())
        except Exception:
            pass
    if isinstance(val, dict):
        return {k: clean_value(v) for k, v in val.items()}
    if isinstance(val, (list, tuple)):
        return [clean_value(v) for v in val]
    return str(val) if type(val).__name__ in ("Timestamp", "date", "datetime") else val


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch property data via HomeHarvest")
    parser.add_argument("--mode", choices=["scout", "inspect"], required=True)
    parser.add_argument("--location", required=True, help="Location, address, or URL")
    parser.add_argument(
        "--listing-types",
        default="for_sale,off_market",
        help="Comma-separated HomeHarvest listing types",
    )
    parser.add_argument("--limit", type=int, default=100)
    args = parser.parse_args()

    script_dir = os.path.dirname(os.path.abspath(__file__))
    sys.path = [p for p in sys.path if os.path.abspath(p or ".") != script_dir]
    try:
        from homeharvest import scrape_property
    except ImportError as exc:
        print(
            json.dumps(
                {
                    "error": "PROVIDER_UNAVAILABLE",
                    "message": f"homeharvest Python package is not installed: {exc}",
                }
            ),
            file=sys.stderr,
        )
        return 3

    listing_types = [t.strip() for t in args.listing_types.split(",") if t.strip()]
    if args.mode == "inspect":
        listing_types = ["for_sale", "off_market", "sold", "pending"]

    try:
        df = scrape_property(
            location=args.location,
            listing_type=listing_types,
            limit=args.limit,
        )
    except Exception as exc:
        print(
            json.dumps(
                {
                    "error": "UPSTREAM_ERROR",
                    "message": str(exc),
                }
            ),
            file=sys.stderr,
        )
        return 4

    records = []
    if df is not None and len(df) > 0:
        for raw in df.to_dict(orient="records"):
            records.append(clean_value(raw))

    print(json.dumps({"records": records}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
