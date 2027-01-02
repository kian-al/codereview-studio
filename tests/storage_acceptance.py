"""Executable F-025 checks. All data is created in disposable, isolated directories."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile
import unittest


HOST = Path(sys.argv.pop(1)).resolve(strict=True)
STARTUP = """CREATE TABLE startup(id INTEGER PRIMARY KEY CHECK(id=1), launches INTEGER NOT NULL);
INSERT INTO startup VALUES(1,7);"""
FRAMES = b"".join((json.dumps(dict(jsonrpc="2.0", id=i, method=method, params=params)) + "\n").encode()
                  for i, (method, params) in enumerate([
                      ("system.initialize", dict(protocolVersion="1.0", clientVersion="audit", maxFrameBytes=4096)),
                      ("projects.list", {}),
                      ("system.shutdown", dict(timeoutMs=3000)),
                  ], 1))


class StorageAcceptance(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="crs-storage-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.path = self.root / "verification.sqlite"

    def run_host(self):
        return subprocess.run([str(HOST), "--data-dir", str(self.root)], cwd=self.root,
                              input=FRAMES, capture_output=True, timeout=40)

    def start(self):
        result = self.run_host()
        self.assertEqual(result.returncode, 0)
        replies = [json.loads(line) for line in result.stdout.splitlines()]
        self.assertEqual([r["id"] for r in replies], [1, 2, 3])
        self.assertEqual(replies[0]["result"]["protocolVersion"], "1.0")
        self.assertTrue(replies[2]["result"]["walCheckpointed"])
        return replies[1]["result"]["projects"]

    def snapshot(self):
        return {p.name: p.read_bytes() for p in self.root.glob("verification.sqlite*")}

    def reject(self, reason=None):
        before = self.snapshot()
        result = self.run_host()
        self.assertEqual(before, self.snapshot(), "startup changed fixture bytes or companions")
        self.assertEqual(result.returncode, 1)
        self.assertFalse(result.stdout)
        if reason:
            self.assertIn(reason.encode(), result.stderr)

    def test_legacy_schemas_require_offline_import(self):
        for source, reason in (("server/db.ts", "LegacyNode"),
                               ("backend/CodeReviewStudio.Backend/Storage/SqliteStore.cs", "LegacyDotNet")):
            with self.subTest(source=source):
                sql = (Path(__file__).resolve().parents[1] / source).read_text(encoding="utf-8")
                with closing(sqlite3.connect(self.path)) as db:
                    for statement in re.findall(r"CREATE TABLE IF NOT EXISTS \w+\s*\(.*?\);", sql, re.S):
                        db.executescript(statement)
                    db.execute("INSERT INTO schema_migrations VALUES (1,'initial_core_schema','fixture')")
                    db.commit()
                self.reject(reason)
                self.path.unlink()

    def seed(self, extra=""):
        with closing(sqlite3.connect(self.path)) as db:
            db.executescript(STARTUP + extra)

    def check_catalog(self, count):
        with closing(sqlite3.connect(self.path.as_uri() + "?mode=ro", uri=True)) as db:
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchall(), [("ok",)])
            self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
            self.assertEqual(db.execute("PRAGMA user_version").fetchone(), (3,))
            self.assertEqual(db.execute("SELECT id,launches FROM startup").fetchall(), [(1, count)])
            self.assertEqual(db.execute("SELECT count(*) FROM projects").fetchone(), (0,))

    def test_populated_catalog_preserved(self):
        self.start()
        expected = dict(projectId="0194ffae-91a2-7f12-a920-e0dc12056c4b",
                        name="Example", headSha="a" * 40, description="Preserved")
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("INSERT INTO projects(id,path,name,head_sha,description) VALUES(?,?,?,?,?)",
                       (expected["projectId"], str(self.root / "Example"), expected["name"],
                        expected["headSha"], expected["description"]))
            db.commit()
        self.assertEqual(self.start(), [expected])
        self.assertEqual(self.start(), [expected])
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchall(), [("ok",)])
            self.assertEqual(db.execute("SELECT path FROM projects").fetchall(), [(str(self.root / "Example"),)])

    def test_extra_table(self):
        self.start()
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("CREATE TABLE unexpected(x)")
        self.reject()

    def test_orphan_shm(self):
        Path(str(self.path) + "-shm").write_bytes(b"orphan")
        self.reject()

    def test_bad_header(self):
        self.path.write_bytes(b"not a database")
        self.reject()

    def test_unknown_negative(self):
        self.seed("PRAGMA user_version=-1;")
        self.reject()

    def test_wrong_version_one_shape(self):
        self.seed("CREATE TABLE projects(id,path,name,head_sha,description); PRAGMA user_version=1;")
        self.reject()

    def test_extra_trigger(self):
        self.start()
        with closing(sqlite3.connect(self.path)) as db:
            db.executescript("CREATE TRIGGER unexpected AFTER UPDATE ON startup BEGIN SELECT 1; END;")
        self.reject()

    def test_future_version(self):
        self.start()
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("PRAGMA user_version=77")
        self.reject()

    def test_orphan_journal(self):
        Path(str(self.path) + "-journal").write_bytes(b"orphan")
        self.reject()

    def test_orphan_wal(self):
        Path(str(self.path) + "-wal").write_bytes(b"orphan")
        self.reject()

    def test_malformed_wal(self):
        self.seed()
        Path(str(self.path) + "-wal").write_bytes(b"invalid")
        self.reject()

    def test_malformed_journal(self):
        self.seed()
        Path(str(self.path) + "-journal").write_bytes(b"invalid")
        self.reject()

    def interrupted_writer(self, script):
        # Abrupt process termination leaves real WAL and SHM files behind.
        code = """import os, sqlite3, sys
db = sqlite3.connect(sys.argv[1])
db.executescript("PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;" + sys.argv[2])
os._exit(17)
"""
        result = subprocess.run([sys.executable, "-c", code, str(self.path), script], timeout=20)
        self.assertEqual(result.returncode, 17)
        for suffix in ("-wal", "-shm"):
            self.assertGreater(Path(str(self.path) + suffix).stat().st_size, 0)

    def test_unknown_wal_overlay(self):
        self.seed()
        self.interrupted_writer("CREATE TABLE unexpected(x); PRAGMA user_version=77;")
        self.reject()

    def test_interrupted_ddl(self):
        self.seed()
        self.interrupted_writer("""
            UPDATE startup SET launches=12;
            PRAGMA cache_size=2;
            BEGIN IMMEDIATE;
            CREATE TABLE partial(x);
            INSERT INTO partial VALUES(zeroblob(131072));
            PRAGMA user_version=77;
        """)
        self.assertEqual(self.start(), [])
        self.check_catalog(13)
        with closing(sqlite3.connect(self.path)) as db:
            self.assertFalse(db.execute("SELECT 1 FROM sqlite_schema WHERE name='partial'").fetchall())

    def test_supported_upgrade(self):
        self.seed()
        self.assertEqual(self.start(), [])
        self.check_catalog(8)
        self.assertEqual(self.start(), [])
        self.check_catalog(9)

    def test_checkpoint_after_writer_releases(self):
        self.seed()
        self.start()
        # Hold a separate WAL writer until the host receives shutdown.
        import time
        from threading import Timer
        with subprocess.Popen([str(HOST), "--data-dir", str(self.root)], cwd=self.root,
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE) as host:
            watchdog = Timer(40, host.kill)
            watchdog.start()
            try:
                frames = FRAMES.splitlines(keepends=True)
                host.stdin.write(b"".join(frames[:2]))
                host.stdin.flush()
                self.assertEqual(json.loads(host.stdout.readline())["id"], 1)
                self.assertEqual(json.loads(host.stdout.readline())["result"]["projects"], [])
                with closing(sqlite3.connect(self.path)) as writer:
                    writer.execute("BEGIN IMMEDIATE")
                    host.stdin.write(frames[2])
                    host.stdin.flush()
                    time.sleep(0.15)
                    writer.rollback()
                output, _ = host.communicate(timeout=10)
                self.assertEqual(host.returncode, 0)
                self.assertTrue(json.loads(output)["result"]["walCheckpointed"])
            finally:
                watchdog.cancel()
                if host.poll() is None:
                    host.kill()
        self.check_catalog(9)

    def test_concurrent_migration(self):
        self.seed()
        with ThreadPoolExecutor(2) as pool:
            outcomes = list(pool.map(lambda _: self.run_host(), range(2)))
        # A concurrent opener can serialize or refuse before doing any work.
        # Require at least one success, exact committed count and clean retry.
        successes = 0
        for result in outcomes:
            if result.returncode == 0:
                replies = [json.loads(line) for line in result.stdout.splitlines()]
                self.assertEqual([r["id"] for r in replies], [1, 2, 3])
                self.assertEqual(replies[1]["result"]["projects"], [])
                self.assertTrue(replies[2]["result"]["walCheckpointed"])
                successes += 1
            else:
                self.assertEqual(result.returncode, 1)
                self.assertFalse(result.stdout)
        self.assertGreater(successes, 0)
        self.check_catalog(7 + successes)
        self.assertEqual(self.start(), [])
        self.check_catalog(8 + successes)


if __name__ == "__main__":
    unittest.main(verbosity=2)
