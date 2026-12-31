"""Run offline imports only against disposable historical catalogs and Git repositories."""
from contextlib import closing
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
HOST = Path(sys.argv.pop(1)).resolve(strict=True)
NODE = "server/db.ts"
DOTNET = "backend/CodeReviewStudio.Backend/Storage/SqliteStore.cs"
MARKER = "fixture-encrypted-payload-omitted"


class OfflineImport(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="crs-import-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.source = self.root / "legacy.sqlite"
        self.target = self.root / "new profile"
        self.repo = self.root / "Local Project"
        self.repo.mkdir()

        def git(*args):
            return subprocess.check_output(["git", *args], cwd=self.repo, text=True, timeout=15).strip()

        git("init", "--quiet", "--initial-branch=main")
        git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
            "-c", "core.hooksPath=", "commit", "--quiet", "--no-gpg-sign", "--allow-empty", "-m", "Seed")
        self.sha = git("rev-parse", "HEAD")
        git("branch", "review/local")

    def seed(self, source):
        schema = (ROOT / source).read_text(encoding="utf-8")
        if source == DOTNET:
            schema = re.sub(r"^ {12}", "", schema, flags=re.M)
        with closing(sqlite3.connect(self.source)) as db:
            for statement in re.findall(r"CREATE TABLE IF NOT EXISTS \w+\s*\(.*?\);", schema, re.S):
                db.executescript(statement)
            db.execute("INSERT INTO schema_migrations VALUES(1,'initial_core_schema','2025-01-01T00:00:00Z')")
            db.execute("""INSERT INTO projects(id,name,full_name,host,repo_url,local_path,language,
                        framework,target_branch,indexing_status,last_indexed_commit,custom_instructions,description)
                        VALUES ('legacy-id','Previous','local/Previous','local','',?,'C#','none',
                        'review/local','indexed',?,'Check boundaries','Imported locally')""",
                       (str(self.repo), "f" * 40))
            if source == NODE:
                db.execute("INSERT INTO encrypted_secrets VALUES('fixture',?,'iv','tag','hint','fixture')",
                           (MARKER,))
            db.commit()

    def attempt(self, success=False):
        def snapshot():
            return {p.name: p.read_bytes() for p in self.root.glob("legacy.sqlite*")}

        before = snapshot()
        child = subprocess.run([HOST, "--import-legacy", self.source, "--data-dir", self.target],
                               cwd=self.root, timeout=40, capture_output=True, stdin=subprocess.DEVNULL)
        self.assertEqual(snapshot(), before)
        self.assertEqual(list(self.target.parent.glob(".crs-import-*")), [])
        self.assertEqual(child.stdout, b"")
        self.assertNotIn(MARKER.encode(), child.stderr)
        self.assertNotIn(str(self.root).encode(), child.stderr)
        self.assertEqual(child.returncode, 0 if success else 1)
        if not success:
            self.assertFalse(self.target.exists())

    def bootstrap(self):
        frames = "".join(json.dumps(dict(jsonrpc="2.0", id=i, method=method, params=params)) + "\n"
                         for i, (method, params) in enumerate([
                             ("system.initialize", dict(protocolVersion="1.0", clientVersion="audit",
                                                        maxFrameBytes=65536)),
                             ("workspace.bootstrap", {}),
                             ("system.shutdown", dict(timeoutMs=3000))], 1))
        child = subprocess.run([HOST, "--data-dir", self.target], cwd=self.root,
                               capture_output=True, input=frames, text=True, timeout=40)
        self.assertEqual(child.returncode, 0)
        self.assertNotIn(MARKER, child.stdout + child.stderr)
        self.assertNotIn(str(self.repo), child.stdout.replace("\\\\", "\\"))
        results = [json.loads(line)["result"] for line in child.stdout.splitlines()]
        self.assertTrue(results[2]["walCheckpointed"])
        rows = results[1]["summaries"]
        self.assertEqual(len(rows), 1)
        return rows[0]

    def verify_import(self, source):
        self.seed(source)
        self.attempt(True)
        backup = self.target / "legacy.sqlite.bak"
        active = self.target / "verification.sqlite"
        for path in (backup, active):
            with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
                self.assertEqual(db.execute("PRAGMA integrity_check").fetchall(), [("ok",)])
                self.assertFalse(db.execute("PRAGMA foreign_key_check").fetchall())
                if path == backup:
                    self.assertEqual(db.execute("SELECT id FROM projects").fetchall(), [("legacy-id",)])
                    if source == NODE:
                        self.assertEqual(db.execute("SELECT ciphertext FROM encrypted_secrets").fetchall(),
                                         [(MARKER,)])
                else:
                    self.assertEqual(db.execute("PRAGMA user_version").fetchone(), (3,))
                    self.assertFalse(db.execute("SELECT name FROM sqlite_schema WHERE name='encrypted_secrets'").fetchall())
                    self.assertEqual(db.execute("SELECT default_egress_policy,indexed_tree_oid FROM projects").fetchall(),
                                     [("local-only", "")])
        for file in self.target.glob("verification.sqlite*"):
            self.assertNotIn(MARKER.encode(), file.read_bytes())
        row = self.bootstrap()
        self.assertEqual(row, self.bootstrap())
        self.assertEqual(row, dict(projectId=row["projectId"], name=self.repo.name, headSha=self.sha,
                                   description="Imported locally", targetBranch="review/local",
                                   instructions="Check boundaries"))

    def test_node(self):
        self.verify_import(NODE)

    def test_dotnet(self):
        self.verify_import(DOTNET)

    def test_refusals(self):
        self.seed(NODE)
        for sql in ["UPDATE projects SET target_branch='missing'",
                    "UPDATE projects SET target_branch='main', host='remote'",
                    "UPDATE projects SET host='local', custom_instructions='password=fixture'",
                    "UPDATE projects SET custom_instructions=''; ALTER TABLE projects ADD COLUMN unknown TEXT"]:
            with self.subTest(sql=sql):
                with closing(sqlite3.connect(self.source)) as db:
                    db.executescript(sql)
                self.attempt()

    def test_atomic_batch(self):
        self.seed(NODE)
        other = self.root / "Second Project"
        subprocess.run(["git", "clone", "--no-local", "--quiet", str(self.repo), str(other)],
                       check=True, timeout=20)
        with closing(sqlite3.connect(self.source)) as db:
            db.execute("""INSERT INTO projects(id,name,full_name,host,repo_url,local_path,language,
                       framework,target_branch,indexing_status,last_indexed_commit,custom_instructions,description)
                       VALUES ('second','Second','local/Second','local','',?,'C#','none',
                       'missing','indexed',?,'Second instructions','Separate')""", (str(other), "f" * 40))
            db.commit()
        # The second target fails after the first project has already been staged.
        self.attempt()
        with closing(sqlite3.connect(self.source)) as db:
            db.execute("UPDATE projects SET target_branch='main' WHERE id='second'")
            db.commit()
        self.attempt(True)
        active = self.target / "verification.sqlite"
        with closing(sqlite3.connect(active.as_uri() + "?mode=ro", uri=True)) as db:
            self.assertEqual(db.execute("SELECT name,description,target_branch,custom_instructions FROM projects ORDER BY name").fetchall(),
                             [("Local Project", "Imported locally", "review/local", "Check boundaries"),
                              ("Second Project", "Separate", "main", "Second instructions")])
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchall(), [("ok",)])

    def test_repository_destination(self):
        self.seed(DOTNET)
        self.target = self.repo / "private-profile"
        self.attempt()

    def test_bad_header(self):
        self.seed(NODE)
        with self.source.open("r+b") as stream:
            stream.write(b"bad fixture")
        self.attempt()

    def test_companion(self):
        self.seed(DOTNET)
        Path(str(self.source) + "-wal").write_bytes(b"fixture")
        self.attempt()

    def test_existing_profile(self):
        self.seed(DOTNET)
        self.target.mkdir()
        catalog = self.target / "verification.sqlite"
        catalog.write_bytes(b"do not replace")
        result = subprocess.run([HOST, "--import-legacy", self.source, "--data-dir", self.target],
                                cwd=self.root, capture_output=True, timeout=40, stdin=subprocess.DEVNULL)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(list(self.target.iterdir()), [catalog])
        self.assertEqual(catalog.read_bytes(), b"do not replace")


if __name__ == "__main__":
    unittest.main(verbosity=2)
