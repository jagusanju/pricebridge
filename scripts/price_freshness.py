#!/usr/bin/env python3
"""Is a scheduled price update due?

GitHub starts scheduled workflows late or not at all when it is busy, so "Update prices" is
scheduled every 2 hours and each scheduled run first asks this script whether the prices on
main are at least MIN_HOURS old. If they are fresher (a run 2 or 4 hours after the last update,
or after a manual run), the run stops here instead of fetching every store again. Stores still
see about one visit every 6 hours, but a dropped run is made up 2 hours later, not 6.

Usage: python3 scripts/price_freshness.py [min_hours]
Prints the age and, on GitHub Actions, writes due=true/false to $GITHUB_OUTPUT.
Prices that can't be read count as due, so a broken file never stops updates.
"""
import datetime as dt
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRICES = os.path.join(ROOT, "prices.js")
MIN_HOURS = 5


def hours_since_update(path=PRICES, now=None):
    """Hours since prices.js was generated, or None if it can't be read."""
    try:
        txt = open(path, encoding="utf-8").read()
        stamp = json.loads(txt[txt.index("{"): txt.rindex("}") + 1])["generatedAt"]
        made = dt.datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    except (OSError, ValueError, KeyError, TypeError):
        return None
    if made.tzinfo is None:
        return None
    now = now or dt.datetime.now(dt.timezone.utc)
    return (now - made).total_seconds() / 3600


def is_due(age, min_hours=MIN_HOURS):
    return age is None or age < 0 or age >= min_hours


def main(argv):
    min_hours = float(argv[1]) if len(argv) > 1 else MIN_HOURS
    age = hours_since_update()
    due = is_due(age, min_hours)
    shown = "unknown" if age is None else f"{age:.1f} h"
    print(f"Prices on main are {shown} old; update {'due' if due else 'not due'} (minimum {min_hours} h).")
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(f"due={'true' if due else 'false'}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
