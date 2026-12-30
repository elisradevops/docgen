import asyncio
import os
import unittest
from unittest.mock import Mock, patch

from test_attachment_service import AttachmentService  # installs the module stubs


class TokenScopeTests(unittest.TestCase):
    """The user's token may only be sent to an allowed Azure DevOps server."""

    def headers_sent_to(self, url, allowed="https://tfs.example/tfs/Collection"):
        session = Mock()
        session.get.side_effect = RuntimeError("stop after the request")
        env = {"ADO_ALLOWED_ORG_URLS": allowed} if allowed is not None else {}
        with patch.dict(os.environ, env, clear=True), patch.object(AttachmentService, "_get_session", return_value=session):
            service = AttachmentService("attachments", "minio:9000", "a", "s", url, ".png", "p", "secret-pat")
            asyncio.run(service.process_attachment())
        return session.get.call_args.kwargs["headers"]

    def test_sends_the_token_to_an_allowed_server(self):
        headers = self.headers_sent_to("https://TFS.example:443/tfs/Collection/_apis/wit/attachments/1")
        self.assertIn("Authorization", headers)

    def test_no_token_to_another_host(self):
        for url in (
            "https://evil.example/x.png",
            "http://tfs.example/x.png",
            "https://tfs.example:8443/x.png",
            "https://tfs.example.evil.example/x.png",
            "https://tfs.example@evil.example/x.png",
        ):
            self.assertEqual({}, self.headers_sent_to(url), url)

    def test_no_token_at_all_when_the_setting_is_missing(self):
        self.assertEqual({}, self.headers_sent_to("https://tfs.example/x.png", allowed=None))

    def test_checks_the_server_certificate(self):
        with patch.object(AttachmentService, "_session", None):
            self.assertIsNot(AttachmentService._get_session().verify, False)


if __name__ == "__main__":
    unittest.main()
