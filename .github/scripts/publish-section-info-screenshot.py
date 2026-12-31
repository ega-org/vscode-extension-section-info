"""Publish a commit-bound screenshot without running PR code in the publisher."""

import base64
import io
import json
import os
import re
import struct
import subprocess
from urllib.parse import quote
import zipfile
import zlib


WORKFLOW = ".github/workflows/section-info-screenshot.yml"
PNG_NAME = "section-info-usage.png"
ARTIFACT_NAME = "Automated Section Info screenshot"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
ROW_BYTES = 1 + 1280 * 3
HEIGHT = 800
HEADER = struct.pack(">IIBBBBB", 1280, HEIGHT, 8, 2, 0, 0, 0)
MAX_IMAGE = 1_000_000
MAX_ZIP = 5_000_000


def api(endpoint, *, body=None, raw=False):
    args = [
        "gh", "api", "-H", "Accept: application/vnd.github+json",
        "-H", "X-GitHub-Api-Version: 2026-03-10", endpoint,
    ]
    if body is not None:
        args += ["--method", "PUT", "--input", "-"]
    if raw:
        with subprocess.Popen(args, stdout=subprocess.PIPE) as process:
            data = process.stdout.read(MAX_ZIP + 1)
            if len(data) > MAX_ZIP:
                process.kill()
                raise ValueError("Screenshot download exceeds limit")
            if process.wait():
                raise subprocess.CalledProcessError(process.returncode, args)
            return data
    result = subprocess.run(
        args, input=json.dumps(body).encode() if body is not None else None,
        stdout=subprocess.PIPE, check=True,
    )
    return json.loads(result.stdout)


def positive_id(value):
    return type(value) is int and value > 0


def run_target(run, repository):
    head_repo = run.get("head_repository") or {}
    sha = run.get("head_sha")
    pulls = run.get("pull_requests") or []
    if not (
        run.get("path") == WORKFLOW
        and run.get("event") == "pull_request"
        and run.get("conclusion") == "success"
        and head_repo.get("full_name") == repository
        and positive_id(head_repo.get("id"))
        and isinstance(sha, str) and re.fullmatch(r"[a-f0-9]{40}", sha)
        and positive_id(run.get("id"))
        and positive_id(run.get("run_attempt"))
        and len(pulls) == 1
    ):
        return None
    pull = pulls[0]
    head = pull.get("head") or {}
    if (
        (head.get("repo") or {}).get("id") != head_repo["id"]
        or head.get("sha") != sha
        or not positive_id(pull.get("number"))
    ):
        return None
    return pull["number"], sha, run["id"], run["run_attempt"]


def eligible(pull, repository, sha):
    head = pull.get("head") or {}
    base = pull.get("base") or {}
    return (
        pull.get("state") == "open"
        and (head.get("repo") or {}).get("full_name") == repository
        and (base.get("repo") or {}).get("full_name") == repository
        and head.get("sha") == sha
        and (pull.get("user") or {}).get("type") == "User"
        and pull.get("author_association") in {"OWNER", "MEMBER", "COLLABORATOR"}
    )


def chunk(kind, payload):
    tagged = kind + payload
    return struct.pack(">I", len(payload)) + tagged + struct.pack(">I", zlib.crc32(tagged))


def sanitized_png(archive):
    if len(archive) > MAX_ZIP:
        raise ValueError("Screenshot ZIP exceeds limit")
    with zipfile.ZipFile(io.BytesIO(archive)) as zipped:
        entries = zipped.infolist()
        if len(entries) != 1 or entries[0].filename != PNG_NAME or entries[0].file_size > MAX_IMAGE:
            raise ValueError("Expected exactly one bounded screenshot")
        with zipped.open(entries[0]) as png:
            image = png.read(MAX_IMAGE + 1)
    if len(image) > MAX_IMAGE or not image.startswith(PNG_MAGIC + chunk(b"IHDR", HEADER)):
        raise ValueError("Expected a 1280x800 RGB PNG")

    position = len(PNG_MAGIC) + len(chunk(b"IHDR", HEADER))
    data = bytearray()
    ended = False
    while position + 12 <= len(image):
        size, kind = struct.unpack_from(">I4s", image, position)
        end = position + size + 12
        if end > len(image):
            raise ValueError("Truncated PNG chunk")
        payload = image[position + 8:end - 4]
        if image[position:end] != chunk(kind, payload):
            raise ValueError("Invalid PNG checksum")
        if kind == b"IDAT":
            data.extend(payload)
        elif kind == b"IEND" and not size and end == len(image):
            ended = True
            break
        elif not kind[:1].islower():
            raise ValueError("Unexpected critical PNG chunk")
        position = end
    if not data or not ended:
        raise ValueError("Incomplete PNG")

    # Bound inflation and rebuild only the three required chunks, dropping source metadata.
    decoder = zlib.decompressobj()
    pixels = decoder.decompress(data, ROW_BYTES * HEIGHT + 1)
    if (
        len(pixels) != ROW_BYTES * HEIGHT or not decoder.eof or decoder.unused_data
        or any(filter_byte > 4 for filter_byte in pixels[::ROW_BYTES])
    ):
        raise ValueError("Invalid PNG pixel data")
    result = PNG_MAGIC + chunk(b"IHDR", HEADER) + chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b"")
    if len(result) > MAX_IMAGE:
        raise ValueError("Sanitized PNG exceeds limit")
    return result


def publish(run, repository):
    target = run_target(run, repository)
    if target is None:
        print("Skipping an untrusted, ambiguous, or unrelated workflow run.")
        return
    number, sha, run_id, attempt = target
    repo_api = f"repos/{repository}"
    pull_api = f"{repo_api}/pulls/{number}"
    if not eligible(api(pull_api), repository, sha):
        print("Skipping an ineligible or outdated pull request.")
        return

    artifacts = api(f"{repo_api}/actions/runs/{run_id}/artifacts?per_page=100")["artifacts"]
    candidates = [
        entry for entry in artifacts
        if entry["name"] == f"section-info-usage-{attempt}" and entry["expired"] is False
    ]
    if len(candidates) != 1:
        raise ValueError("Expected one screenshot from the verified run attempt")
    artifact = candidates[0]
    size = artifact["size_in_bytes"]
    if not positive_id(artifact["id"]) or not positive_id(size) or size > MAX_ZIP:
        raise ValueError("Invalid screenshot artifact metadata")
    png = sanitized_png(api(f"{repo_api}/actions/artifacts/{artifact['id']}/zip", raw=True))

    if not eligible(api(pull_api), repository, sha):
        print("Skipping a pull request that changed during screenshot processing.")
        return
    image = base64.b64encode(png).decode("ascii")
    html = (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<title>Section Info screenshot</title></head><body>'
        '<h1>Section Info in VS Code</h1>'
        f'<p>PR head: <code>{sha}</code></p>'
        '<p>A TypeScript selection and the Markdown copied from it by Section Info, '
        'shown side by side in VS Code.</p>'
        f'<img alt="Selected code and its copied Markdown" src="data:image/png;base64,{image}">'
        '</body></html>'
    )
    response = api(
        f"{pull_api}/artifacts/{quote(ARTIFACT_NAME, safe='')}",
        body={"type": "embedded_html", "body": html, "commit_oid": sha},
    )
    if response.get("commit_oid") != sha or response.get("body") != html:
        raise ValueError("GitHub did not confirm the requested image and commit")
    print(f"Published PR artifact {response['number']} for {sha}.")


if __name__ == "__main__":
    repo = os.environ["GITHUB_REPOSITORY"]
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
        raise ValueError("Invalid repository name")
    with open(os.environ["GITHUB_EVENT_PATH"], encoding="utf-8") as event:
        publish(json.load(event)["workflow_run"], repo)
