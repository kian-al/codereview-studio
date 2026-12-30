"""Create a committed, deterministic local repository in the runner's temp area."""
import os
from pathlib import Path
import subprocess

root = Path(os.environ["RUNNER_TEMP"]).resolve(strict=True)
repo = root / "Project Fixture"
repo.mkdir()
env = dict(os.environ)
for role in ("AUTHOR", "COMMITTER"):
    env["GIT_" + role + "_NAME"] = "Fixture"
    env["GIT_" + role + "_EMAIL"] = "fixture@example.invalid"
    env["GIT_" + role + "_DATE"] = "1700000000 +0000"


def git(*args):
    return subprocess.check_output(["git", *args], env=env, cwd=repo, text=True).strip()


git("init", "--initial-branch=main", "--object-format=sha1")
git("-c", "commit.gpgsign=false", "commit", "--allow-empty", "-m", "Fixture")
if git("rev-parse", "HEAD") != "018aa86ac184522052cbc9269bc8d781f845143e":
    raise RuntimeError("Unexpected fixture revision")
with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as output:
    print("CRS_TEST_REPO=" + str(repo), file=output)
