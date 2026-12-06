"""Pinned build-time download. The installed app never downloads its model."""

import hashlib
import json
import subprocess
import tarfile
import tempfile
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
namespace = (
    "l1"
    if "--l1" in sys.argv
    else "tts"
    if "--tts" in sys.argv
    else "accent"
    if "--legacy-accent" in sys.argv
    else "voxlect"
)
manifest = json.loads((ROOT / f"model/{namespace}-manifest.json").read_text())
folder = ROOT / f"model-cache/{namespace}"


def valid():
    return all(
        (folder / name).is_file()
        and hashlib.sha256((folder / name).read_bytes()).hexdigest() == digest
        for name, digest in manifest["files"].items()
    )


if not valid():
    folder.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder.parent) as temporary:
        archive = Path(temporary) / "model.tar.gz"
        subprocess.run(
            [
                "/usr/bin/curl",
                "--fail",
                "--location",
                "--retry",
                "3",
                manifest["archive"]["url"],
                "--output",
                str(archive),
            ],
            check=True,
        )
        if (
            hashlib.sha256(archive.read_bytes()).hexdigest()
            != manifest["archive"]["sha256"]
        ):
            raise RuntimeError("Accent archive checksum mismatch")
        with tarfile.open(archive) as packed:
            members = packed.getmembers()
            if {member.name for member in members} != set(manifest["files"]) or any(
                not member.isfile() for member in members
            ):
                raise RuntimeError("Unexpected accent archive contents")
            folder.mkdir(exist_ok=True)
            for member in members:
                data = packed.extractfile(member).read()
                if hashlib.sha256(data).hexdigest() != manifest["files"][member.name]:
                    raise RuntimeError("Accent file checksum mismatch")
                target = folder / member.name
                temporary_target = target.with_suffix(target.suffix + ".part")
                temporary_target.write_bytes(data)
                temporary_target.replace(target)
    if not valid():
        raise RuntimeError("Accent model verification failed")
print("Verified offline model:", manifest["version"])
