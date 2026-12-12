#!/usr/bin/env python3
"""Render bounded, reviewable SQL locally. Never connects to a database."""
import argparse
from pathlib import Path
import re
import sys
import uuid

OPERATIONS = Path(__file__).resolve().parents[1] / "supabase" / "operations"


def render(action, *, state_sha256=None, build_sha256=None, approval_sha256=None, run_id=None):
    if action not in {"preflight", "open", "close", "snapshot"}:
        raise ValueError("unknown_action")
    values = {}
    if action == "open":
        for name, value in (("STATE_SHA256", state_sha256), ("BUILD_SHA256", build_sha256),
                            ("APPROVAL_SHA256", approval_sha256)):
            if not isinstance(value, str) or not re.fullmatch(r"[0-9a-f]{64}", value):
                raise ValueError("invalid_" + name.lower())
            values[name] = value
    if action in {"open", "close"}:
        try:
            parsed = uuid.UUID(run_id)
        except (ValueError, TypeError, AttributeError):
            raise ValueError("invalid_run_id") from None
        if str(parsed) != run_id or parsed.version != 4:
            raise ValueError("invalid_run_id")
        values["RUN_ID"] = run_id
    sql = (OPERATIONS / ("google-play-test-window-" + action + ".sql")).read_text()
    for name, value in values.items():
        sql = sql.replace("__" + name + "__", value)
    if re.search(r"__[A-Z_]+__", sql):
        raise ValueError("unresolved_sql_placeholder")
    return sql


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("preflight", "open", "close", "snapshot"), default="preflight", nargs="?")
    parser.add_argument("--state-sha256")
    parser.add_argument("--build-sha256")
    parser.add_argument("--approval-sha256")
    parser.add_argument("--run-id")
    args = parser.parse_args()
    try:
        print(render(args.action, state_sha256=args.state_sha256, build_sha256=args.build_sha256,
                     approval_sha256=args.approval_sha256, run_id=args.run_id), end="")
    except (ValueError, OSError) as error:
        print("SQL rendering stopped: " + (str(error) if isinstance(error, ValueError) else "template_unavailable"), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
