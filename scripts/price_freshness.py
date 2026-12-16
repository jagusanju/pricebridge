#!/usr/bin/env python3
"""Is a scheduled price update due?

GitHub starts scheduled workflows late or not at all when it is busy, so "Update prices" is
scheduled every 2 hours and each scheduled run first asks this script whether the prices on
main are at least MIN_HOURS old. If they are fresher (a run 2 or 4 hours after the last update,
or after a manual run), the run stops here instead of fetching every store again. Stores still
see about one visit every 6 hours, but a dropped run is made up 2 hours later, not 6.

Usage: python3 scripts/price_freshness.py [min_hours]
Prints the age and, on GitHub Actions, writes due=true/false to $GITHUB_OUTPUT.

       python3 scripts/price_freshness.py --wait
Used by keep-prices-fresh.yml, the backup for dropped scheduled runs: writes wait=<seconds> (how long
to sleep before the prices are due, between MIN_WAIT_HOURS and MAX_WAIT_HOURS) and due=true/false.
Prices that can't be read count as due, so a broken file never stops updates.
"""
import datetime as dt
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRICES = os.path.join(ROOT, "prices.js")
MIN_HOURS = 5
MIN_WAIT_HOURS = 2   # the backup never starts runs more often than this, even while every run fails
MAX_WAIT_HOURS = 5   # a GitHub job may run at most 6 hours
WAIT_MARGIN_HOURS = 0.25  # sleep a little past the due time: waking exactly on it found the prices 1 s short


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


def wait_seconds(age, min_hours=MIN_HOURS):
    """Seconds the backup should sleep before checking again: until the prices are due, but at least
    MIN_WAIT_HOURS (so a run that keeps failing isn't restarted over and over) and at most MAX_WAIT_HOURS."""
    left = 0 if is_due(age, min_hours) else min_hours - age + WAIT_MARGIN_HOURS
    return int(min(max(left, MIN_WAIT_HOURS), MAX_WAIT_HOURS) * 3600)


def main(argv):
    wait = "--wait" in argv
    argv = [a for a in argv if a != "--wait"]
    min_hours = float(argv[1]) if len(argv) > 1 else MIN_HOURS
    age = hours_since_update()
    due = is_due(age, min_hours)
    shown = "unknown" if age is None else f"{age:.1f} h"
    print(f"Prices on main are {shown} old; update {'due' if due else 'not due'} (minimum {min_hours} h).")
    lines = [f"due={'true' if due else 'false'}"]
    if wait:
        secs = wait_seconds(age, min_hours)
        print(f"Next check in {secs / 3600:.1f} h.")
        lines.append(f"wait={secs}")
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write("".join(line + "\n" for line in lines))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
