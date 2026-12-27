"""Offline response boundaries. No account or real search."""
import unittest
from feishu import summaries


class SummaryTests(unittest.TestCase):
    def test_summary(self):
        row = {"title": "样本", "url": "https://team.feishu.cn/docx/example", "owner": "private"}
        results = summaries({"data": {"docs_entities": [row]*8}})
        self.assertEqual(len(results), 5)
        self.assertEqual(results[0], {"title": row["title"], "url": row["url"]})

    def test_untrusted_link(self):
        rows = [{"title": "样本", "url": "https://not-feishu.cn/private"}]
        self.assertEqual(summaries({"docs_entities": rows})[0]["url"], "")

    def test_error_not_empty(self):
        with self.assertRaises(ValueError):
            summaries({"code": 403, "msg": "denied"})


if __name__ == "__main__":
    unittest.main()
