"""Cross-check the real sidecar database after both supervised exits."""
from pathlib import Path
import os
import sqlite3

data = Path(os.environ["RUNNER_TEMP"]) / "crs-shell-test" / "verification.sqlite"
with sqlite3.connect(data.resolve(strict=True).as_uri() + "?mode=ro", uri=True) as db:
    if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise RuntimeError("SQLite integrity failure")
    if db.execute("PRAGMA user_version").fetchone() != (1,):
        raise RuntimeError("Unexpected project migration")
    if db.execute("SELECT launches FROM startup").fetchall() != [(2,)]:
        raise RuntimeError("Unexpected number of sidecar launches")
    rows = db.execute("SELECT name, head_sha, description FROM projects").fetchall()
    if rows != [("Project Fixture", "018aa86ac184522052cbc9269bc8d781f845143e",
                 "Review locally, keep settings")]:
        raise RuntimeError("Unexpected persisted project")
print("Project and description restored after two launches. Schema 1 and integrity verified.")
