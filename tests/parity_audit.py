"""Audit the current Release host with a fresh disposable catalog. This is not a parity gate."""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
MATRIX = ROOT / "docs/architecture/BACKEND-PARITY-MATRIX.md"
SHARED = {"projects.updateBranch", "git.inspect", "workspace.bootstrap", "settings.update", "projects.updateInstructions", "system.initialize", "system.health", "system.shutdown", "projects.list"}
EXTRA = {"git.resolveBranch", "storage.status", "system.cancel", "projects.inspect", "projects.register"}
FIXTURE = "projects.createFixtureRepo"
# Never derive probes from new documentation or send provider parameters.
MISSING = """
projects.importLocal projects.refreshDiff projects.syncRemote
projects.reindex projects.detectStale
rules.discover rules.toggle rules.upsert rules.delete reviews.run
findings.updateStatus comments.add providers.update providers.setSecret
providers.deleteSecret providers.testConnection providers.listModels
privacy.setConsent jobs.list jobs.cancel prs.getDiff intelligence.getProjectGraph
jobs.get rules.approve
""".split()


def audit(host):
    rows = re.findall(r"^\|\s*\d+\s*\|\s*`([^`]+)`", MATRIX.read_text(encoding="utf-8"), re.M)
    expected = SHARED | set(MISSING) | {FIXTURE}
    if set(rows) != expected or len(rows) != len(expected):
        raise RuntimeError("Matrix changed. Review the probe inventory first.")
    print("Release host SHA256", hashlib.sha256(host.read_bytes()).hexdigest())
    with tempfile.TemporaryDirectory(prefix="crs-parity-") as folder:
        with concurrent.futures.ThreadPoolExecutor(1) as pool, subprocess.Popen(
            [str(host), "--data-dir", folder], cwd=folder, stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        ) as process:
            sequence = 0

            def call(method, **params):
                nonlocal sequence
                sequence += 1
                request = dict(jsonrpc="2.0", id=sequence, method=method, params=params)
                process.stdin.write((json.dumps(request) + "\n").encode())
                process.stdin.flush()
                line = pool.submit(process.stdout.readline, 4098).result(timeout=20)
                assert line.endswith(b"\n") and len(line) <= 4097, method
                frame = json.loads(line)
                assert frame["jsonrpc"] == "2.0" and frame["id"] == sequence, method
                if method in ("git.resolveBranch", "projects.updateBranch", "projects.updateInstructions", "git.inspect"):
                    assert frame["error"]["code"] == -32001, method
                    return
                if method in SHARED:
                    assert set(frame) == {"jsonrpc", "id", "result"}, method
                    return frame["result"]
                assert set(frame) == {"jsonrpc", "id", "error"}, method
                assert frame["error"]["code"] == -32601, method

            try:
                hello = call("system.initialize", protocolVersion="1.0",
                             clientVersion="parity-audit", maxFrameBytes=4096)
                assert hello["protocolVersion"] == "1.0" and hello["maxFrameBytes"] == 4096
                assert hello["osCredentialBackend"] == "unavailable"
                capabilities = hello["capabilities"]
                assert len(capabilities) == 13 and set(capabilities) == ((SHARED - {'system.initialize'}) | EXTRA), (
                    "Capability drift. Stop and review before any further calls."
                )
                health = call("system.health")
                assert health["ok"] and health["launchCount"] == 1
                assert call("projects.list") == {"projects": []}
                assert health["gitAvailable"] == hello["gitAvailable"]
                assert health["gitVersion"] == hello["gitVersion"]
                initial = call("workspace.bootstrap")
                assert initial["summaries"] == [] and initial["consents"] == []
                assert initial["runtime"]["gitAvailable"] == health["gitAvailable"]
                assert initial["runtime"]["gitVersion"] == health["gitVersion"]
                assert initial["nextCursor"] is None
                desired = dict(tokenBudget=4096, maxConcurrency=2)
                assert call("settings.update", **desired) == desired
                updated = call("workspace.bootstrap")
                assert updated["settings"] == desired
                assert initial["revision"] == "0" and updated["revision"] == "1"
                # Verify routing without registering a repository. Browser tests cover a real save.
                call("projects.updateInstructions", projectId="0194ffae-91a2-7f12-a920-e0dc12056c4b",
                     instructions="Only a fixture")
                call("git.inspect", projectId="0194ffae-91a2-7f12-a920-e0dc12056c4b")
                call("git.resolveBranch", projectId="0194ffae-91a2-7f12-a920-e0dc12056c4b", branch="main")
                call("projects.updateBranch", projectId="0194ffae-91a2-7f12-a920-e0dc12056c4b", branch="main")
                call(FIXTURE)
                for method in MISSING:
                    call(method)
                shutdown = call("system.shutdown", timeoutMs=3000)
                assert shutdown["ok"] and shutdown["walCheckpointed"]
                assert process.wait(timeout=10) == 0
                assert not process.stdout.read(1)
            finally:
                if process.poll() is None:
                    process.kill()
                    process.wait(timeout=10)

        path = Path(folder).resolve() / "verification.sqlite"
        db = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
        try:
            tables = {r[0] for r in db.execute("SELECT name FROM sqlite_schema WHERE type='table'")}
            assert tables == {"startup", "projects", "workspace_revision", "app_settings", "schema_migrations"}
            assert db.execute("PRAGMA user_version").fetchone() == (3,)
            assert db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
            assert db.execute("SELECT COUNT(*) FROM projects").fetchone() == (0,)
        finally:
            db.close()
    print("Matrix rows", len(rows), "production", len(rows)-1, "reachable", sorted(SHARED))
    print("Missing production methods returning -32601", len(MISSING))
    print("Fixture RPC rejected. Additional advertised operations", sorted(EXTRA))
    print("Catalog v3, project settings and migration ledger present. Integrity OK. Production parity remains open.")


if __name__ == "__main__":
    if not __debug__ or len(sys.argv) != 2:
        raise SystemExit("Use python tests/parity_audit.py <trusted Release host executable> with assertions enabled")
    audit(Path(sys.argv[1]).resolve(strict=True))
