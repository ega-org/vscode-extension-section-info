import copy
import importlib.util
import io
from pathlib import Path
import unittest
from unittest.mock import patch
import zipfile
import zlib


spec = importlib.util.spec_from_file_location(
    "publisher", Path(__file__).with_name("publish-section-info-screenshot.py")
)
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)

REPO = "ega-org/vscode-extension-section-info"
SHA = "1" * 40
HEAD = {"repo": {"id": 3, "full_name": REPO}, "sha": SHA}
RUN = {
    "id": 4,
    "run_attempt": 2,
    "path": publisher.WORKFLOW,
    "event": "pull_request",
    "conclusion": "success",
    "head_repository": HEAD["repo"],
    "head_sha": SHA,
    "pull_requests": [{"number": 7, "head": HEAD}],
}
PULL = {
    "state": "open",
    "head": HEAD,
    "base": {"repo": HEAD["repo"]},
    "user": {"type": "User"},
    "author_association": "MEMBER",
}


def screenshot(*, extra_pixels=0, extra_entry=False):
    buffer = io.BytesIO()
    pixels = bytes(publisher.ROW_BYTES * publisher.HEIGHT + extra_pixels)
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr(
            publisher.PNG_NAME,
            publisher.PNG_MAGIC
            + publisher.chunk(b"IHDR", publisher.HEADER)
            + publisher.chunk(b"tEXt", b"Comment\x00untrusted metadata")
            + publisher.chunk(b"IDAT", zlib.compress(pixels))
            + publisher.chunk(b"IEND", b""),
        )
        if extra_entry:
            archive.writestr("../unexpected", b"unexpected")
    return buffer.getvalue()


class ScreenshotPublisherTests(unittest.TestCase):
    def test_only_accepts_the_unambiguous_successful_capture_for_this_head(self):
        self.assertEqual(publisher.run_target(RUN, REPO), (7, SHA, 4, 2))
        for field, value in {
            "path": ".github/workflows/another.yml",
            "event": "push",
            "conclusion": "failure",
            "head_repository": {"full_name": "fork/repo", "id": 3},
            "head_sha": "2" * 40,
            "pull_requests": RUN["pull_requests"] * 2,
        }.items():
            with self.subTest(field=field):
                self.assertIsNone(publisher.run_target({**RUN, field: value}, REPO))

    def test_rejects_bots_forks_stale_heads_and_external_authors(self):
        self.assertTrue(publisher.eligible(PULL, REPO, SHA))
        for field, value in {
            "head": {**HEAD, "repo": {"full_name": "fork/repo"}},
            "user": {"type": "Bot"},
            "author_association": "CONTRIBUTOR",
            "state": "closed",
        }.items():
            with self.subTest(field=field):
                self.assertFalse(publisher.eligible({**PULL, field: value}, REPO, SHA))
        self.assertFalse(publisher.eligible(PULL, REPO, "2" * 40))

    def test_removes_metadata_and_rejects_extra_files_or_pixel_data(self):
        self.assertNotIn(b"tEXt", publisher.sanitized_png(screenshot()))
        with self.assertRaises(ValueError):
            publisher.sanitized_png(screenshot(extra_entry=True))
        with self.assertRaises(ValueError):
            publisher.sanitized_png(screenshot(extra_pixels=10))

    def test_artifact_is_bound_to_attempt_and_head_and_rechecks_before_write(self):
        archive = screenshot()
        artifacts = {"artifacts": [
            {"id": 97, "name": "section-info-usage-1", "expired": False, "size_in_bytes": 100},
            {"id": 98, "name": "section-info-usage-2", "expired": False, "size_in_bytes": len(archive)},
        ]}
        stale = copy.deepcopy(PULL)
        stale["head"]["sha"] = "2" * 40
        prefix = f"repos/{REPO}"
        with patch.object(publisher, "api", side_effect=[PULL, artifacts, archive, stale]) as api:
            publisher.publish(RUN, REPO)
            self.assertEqual(api.call_count, 4)
            api.assert_any_call(f"{prefix}/actions/artifacts/98/zip", raw=True)

        calls = iter([PULL, artifacts, archive, PULL])

        def fake_api(endpoint, *, body=None, raw=False):
            if body is None:
                return next(calls)
            self.assertEqual(endpoint, f"{prefix}/pulls/7/artifacts/Automated%20Section%20Info%20screenshot")
            self.assertEqual(body["commit_oid"], SHA)
            self.assertIn("data:image/png;base64,", body["body"])
            return {**body, "number": 1}

        with patch.object(publisher, "api", side_effect=fake_api) as api:
            publisher.publish(RUN, REPO)
            self.assertEqual(api.call_count, 5)
