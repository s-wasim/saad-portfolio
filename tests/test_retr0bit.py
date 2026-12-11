"""Checks on /retr0bit: the Retr0Bit developer arcade and its privacy page.
Run from the repo root:  python3 -m unittest tests.test_retr0bit"""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
import pages  # noqa: E402
from PIL import Image  # noqa: E402


ARCADE = ['retr0bit/index.html', 'retr0bit/minimal-retro-launcher/index.html']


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


class Art(unittest.TestCase):
    SIZES = {'facade': (192, 72), 'facade-glow': (192, 72), 'paving': (16, 16), 'awning': (32, 8), 'carpet': (256, 256), 'wood': (128, 128), 'marquee-1': (96, 24),
             'marquee-2': (96, 24), 'marquee-3': (96, 24), 'side-1': (20, 46), 'side-2': (20, 46), 'side-3': (20, 46),
             'poster-launcher': (24, 32), 'poster-soon': (24, 32), 'poster-rpg': (24, 32), 'tape': (32, 4),
             'storefront-flat': (576, 216)}

    def img(self, name):
        return Image.open(ROOT / 'retr0bit/assets/tex' / (name + '.png')).convert('RGBA')

    def colours(self, name):
        return {'#%02x%02x%02x' % p[:3] for p in self.img(name).getdata() if p[3] > 0}

    def test_sizes(self):
        for n, size in self.SIZES.items():
            self.assertEqual(self.img(n).size, size, n)

    def test_logo_colours(self):
        self.assertIn('#ffb347', self.colours('logo-retr'))
        self.assertIn('#ff3d8b', self.colours('logo-0'))
        self.assertIn('#9b7bff', self.colours('logo-bit'))

    def test_doorway_is_cut_out(self):
        self.assertEqual(self.img('facade').getpixel((96, 70))[3], 0)

    def test_launcher_colours(self):
        self.assertIn('#ffe070', self.colours('marquee-2'))
        self.assertTrue({'#ffa840', '#ffe070'} & self.colours('side-2'))


class Pages(unittest.TestCase):
    STEPS = ['rpg-home', 'rpg-workshop', 'rpg-hall', 'rpg-gate', 'launcher-video', 'launcher-weather', 'launcher-time',
             'launcher-palette', 'launcher-drawer', 'launcher-limit', 'launcher-play', 'soon-note']

    def test_steps_present_in_order(self):
        for p in ARCADE:
            self.assertEqual(re.findall(r'data-step="([\w-]+)"', read(p)), self.STEPS, p)

    def test_noindex_until_launch(self):
        for p in ARCADE + ['retrobit/index.html']:
            self.assertIn('<meta name="robots" content="noindex">', read(p), p)

    def test_start_and_canonical(self):
        app = read('retr0bit/minimal-retro-launcher/index.html')
        self.assertIn('data-start="launcher-video"', app)
        self.assertIn('<link rel="canonical" href="https://saad-dev.com/retr0bit/minimal-retro-launcher/">', app)
        self.assertIn('data-start="street"', read('retr0bit/index.html'))

    def test_links(self):
        for p in ARCADE:
            h = read(p)
            self.assertIn('href="https://play.google.com/store/apps/details?id=com.swasim.minretrolauncher"', h)
            self.assertIn('mailto:s.w150700@hotmail.com', h)
            self.assertIn('href="/retr0bit/minimal-retro-launcher/privacy/"', h)
            self.assertNotRegex(h, r'<a [^>]*href="/(cv|services)')
            self.assertRegex(h, r'(?s)<button id="mute"[^>]*>.*?SOUND ON</button>')

    def test_forward(self):
        self.assertIn('url=/retr0bit/', read('retrobit/index.html'))

    def test_app_page_is_generated(self):
        site = json.loads(read('data/site.json'))
        self.assertEqual(read(ARCADE[1]), pages.retr0bit_app_page(read(ARCADE[0]), site['retr0bit']['apps'][0]))

    def test_no_app_code_shipped(self):
        bad = re.compile(r'SkyRenderer|SolarClock|Paywall|Lockdown|UsageMath|PixelGlyphs|mrl-core|window\.MRL')
        for f in (ROOT / 'retr0bit').rglob('*'):
            if f.suffix in {'.html', '.js', '.css', '.json', '.svg'}:
                self.assertIsNone(bad.search(f.read_text('utf-8')), f)


if __name__ == '__main__':
    unittest.main()
