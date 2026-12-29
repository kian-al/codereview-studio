"""Require two real Tauri launches with correlated React and SQLite readiness."""
from pathlib import Path
import os
import re
import signal
import subprocess
import sys


def launch(binary):
    process = subprocess.Popen(
        [str(binary), "--verify-and-exit"],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
        text=True,
    )
    try:
        output, _ = process.communicate(timeout=90)
    except subprocess.TimeoutExpired:
        os.killpg(process.pid, signal.SIGKILL)
        process.wait()
        raise RuntimeError("Timed out waiting for native readiness") from None
    if process.returncode:
        raise RuntimeError(f"Native shell exit {process.returncode}")
    matches = re.findall(r"^CRS verified ([1-9][0-9]*)$", output, re.MULTILINE)
    if len(matches) != 1:
        raise RuntimeError("Expected one verified React/sidecar readiness signal")
    print(f"Native shell exit 0, launch counter {matches[0]}", flush=True)
    return int(matches[0])


if __name__ == "__main__":
    exe = Path(sys.argv[1]).resolve(strict=True)
    first = launch(exe)
    if launch(exe) != first + 1:
        raise RuntimeError("Unexpected counter after native restart")
    print("Native restart and launch counter verified")
