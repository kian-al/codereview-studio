"""Cross-check the real sidecar database after both supervised exits."""
from pathlib import Path
import os
import sqlite3

data = Path(os.environ["RUNNER_TEMP"]) / "crs-shell-test" / "verification.sqlite"
with sqlite3.connect(data.resolve(strict=True).as_uri() + "?mode=ro", uri=True) as db:
    if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise RuntimeError("SQLite integrity failure")
    if db.execute("PRAGMA user_version").fetchone() != (3,):
        raise RuntimeError("Unexpected project migration")
    if db.execute("SELECT launches FROM startup").fetchall() != [(2,)]:
        raise RuntimeError("Unexpected number of sidecar launches")
    if db.execute("SELECT token_budget,max_concurrency FROM app_settings").fetchall() != [(64000, 2)]:
        raise RuntimeError("Review limits did not persist")
    if db.execute("SELECT custom_instructions,default_egress_policy FROM projects").fetchall() != [("Check local conventions", "local-only")]:
        raise RuntimeError("Project policy mismatch")
    if db.execute("SELECT target_branch FROM projects").fetchall() != [("main",)]:
        raise RuntimeError("Review branch lost")
    rows = db.execute("SELECT name, head_sha, description FROM projects").fetchall()
    if rows != [("Project Fixture", "018aa86ac184522052cbc9269bc8d781f845143e",
                 "Review locally, keep settings")]:
        raise RuntimeError("Unexpected persisted project")
print("Project and description restored after two launches. Schema 3, local-only instructions, review limits and integrity verified.")
