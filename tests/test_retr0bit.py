"""Checks on /retr0bit: the Retr0Bit developer arcade and its privacy page.
Run from the repo root:  python3 -m unittest tests.test_retr0bit"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
import pages  # noqa: E402


def read(rel):
    return (ROOT / rel).read_text(encoding='utf-8')


class Privacy(unittest.TestCase):
    PATH = 'retr0bit/minimal-retro-launcher/privacy/index.html'

    def test_markdown_subset(self):
        html = pages.md_to_html('# T\n\n_Eff: **X**_\n\nPara [a](https://x.y/z) & <b>\nmore\n\n- one\n- **two**\n  cont'
                                '\n\n## H2\n\nMail s.w150700@hotmail.com.')
        self.assertIn('<h1>T</h1>', html)
        self.assertIn('<p><em>Eff: <strong>X</strong></em></p>', html)
        self.assertIn('<p>Para <a href="https://x.y/z">a</a> &amp; &lt;b&gt; more</p>', html)
        self.assertIn('<ul><li>one</li><li><strong>two</strong> cont</li></ul>', html)
        self.assertIn('<h2>H2</h2>', html)
        self.assertIn('<a href="mailto:s.w150700@hotmail.com">s.w150700@hotmail.com</a>', html)

    def test_page_complete(self):
        html = read(self.PATH)
        for h in ['What leaves your phone', 'What stays on your phone', 'Sharing, selling, children', 'Changes and contact']:
            self.assertIn('<h2>%s</h2>' % h, html)
        self.assertIn('mailto:s.w150700@hotmail.com', html)
        self.assertNotIn('[DATE]', html)
        self.assertNotIn('[YOUR CONTACT EMAIL]', html)
        self.assertIn('<link rel="canonical" href="https://saad-dev.com/retr0bit/minimal-retro-launcher/privacy/">', html)
        self.assertNotRegex(html, r'<a [^>]*href="/(cv|services)')

    def test_page_is_built_from_source(self):
        site = json.loads(read('data/site.json'))
        self.assertEqual(read(self.PATH), pages.retr0bit_privacy_page(site, read('data/retr0bit/privacy.md')))


if __name__ == '__main__':
    unittest.main()
