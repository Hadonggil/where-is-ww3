import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import social_x_collector as collector


class SocialXTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.output = Path(directory.name) / "cache.json"
        self.output.write_text("old", encoding="utf-8")
        for stub in (
            patch.object(collector, "DEFAULT_QUERIES", ["sample"]),
            patch("sys.argv", ["collector", "--output", str(self.output), "--max-per-query", "1"]),
            patch.dict(os.environ, {}, clear=True),
        ):
            stub.start()
            self.addCleanup(stub.stop)

    @patch("urllib.request.urlopen")
    def test_selected_source_and_one_page_limit(self, get):
        os.environ.update(BLIPBIRD_API_KEY=" new ", TWITTERAPI_IO_API_KEY="old", X_BEARER_TOKEN="official")
        body = {"tweets": [{"id": str(i), "text": "An example post with enough text for the cache",
                            "author": {"userName": "alice"}} for i in (1, 2)], "has_next_page": True}
        get.return_value = io.BytesIO(json.dumps(body).encode())
        self.assertEqual(collector.main(), 0)
        get.assert_called_once()
        request = get.call_args.args[0]
        self.assertEqual(request.host, "api.blipbird.com")
        self.assertEqual(request.get_header("X-api-key"), "new")
        self.assertNotIn("X-api-key", request.headers)
        cache = json.loads(self.output.read_text(encoding="utf-8"))
        self.assertEqual(cache["provider"], "blipbird")
        self.assertEqual(cache["count"], 1)

    @patch("urllib.request.urlopen")
    def test_unconfigured_and_failed_runs_keep_the_previous_cache(self, get):
        self.assertEqual(collector.main(), 0)
        get.assert_not_called()
        os.environ["TWITTERAPI_IO_API_KEY"] = "legacy"
        get.return_value = io.BytesIO(b'{"status":"error","tweets":[]}')
        self.assertEqual(collector.main(), 1)
        self.assertEqual(get.call_args.args[0].host, "api.twitterapi.io")
        self.assertEqual(self.output.read_text(encoding="utf-8"), "old")

    @patch.object(collector, "fetch_via_official_x", return_value=[])
    def test_official_only_configuration(self, fetch):
        os.environ["X_BEARER_TOKEN"] = "official"
        self.assertEqual(collector.main(), 0)
        fetch.assert_called_once_with("official", ["sample"], 1)
