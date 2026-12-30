"""F-025 acceptance check. Only creates synthetic databases in fresh directories."""
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile


def probe(executable, version):
    with tempfile.TemporaryDirectory(prefix="crs-unknown-schema-") as folder:
        path = Path(folder) / "verification.sqlite"
        db = sqlite3.connect(path)
        try:
            db.executescript(f"""
                CREATE TABLE sentinel(x INTEGER);
                INSERT INTO sentinel VALUES(1);
                PRAGMA user_version={version};
            """)
        finally:
            db.close()
        before = path.read_bytes()
        result = subprocess.run(
            [str(executable), "--data-dir", folder], cwd=folder, capture_output=True,
            input=(b'{"jsonrpc":"2.0","id":1,"method":"system.initialize","params":'
                   b'{"protocolVersion":"1.0","clientVersion":"audit","maxFrameBytes":4096}}\n'
                   b'{"jsonrpc":"2.0","id":2,"method":"projects.list","params":{}}\n'
                   b'{"jsonrpc":"2.0","id":3,"method":"system.shutdown","params":{"timeoutMs":3000}}\n'),
            timeout=20,
        )
        unchanged = path.is_file() and path.read_bytes() == before and not any(
            Path(str(path) + suffix).exists() for suffix in ("-wal", "-shm", "-journal")
        )
        refused = result.returncode == 1 and not result.stdout
        print(f"Unknown schema {version}: refused={refused}, unchanged={unchanged}")
        return refused and unchanged


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Pass the trusted Release host executable")
    host = Path(sys.argv[1]).resolve(strict=True)
    results = [probe(host, version) for version in (0, 1, 77)]
    if not all(results):
        raise SystemExit("F-025 open: reject unknown schema before any startup write")
