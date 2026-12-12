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

    def test_indexable(self):
        for p in ARCADE:
            self.assertNotIn('noindex', read(p), p)
        self.assertIn('<meta name="robots" content="noindex">', read('retrobit/index.html'))   # the old address only forwards

    def test_launch_listings(self):
        site = json.loads(read('data/site.json'))
        xml = read('sitemap.xml')
        for path in ('/retr0bit/', '/retr0bit/minimal-retro-launcher/', '/retr0bit/minimal-retro-launcher/privacy/'):
            self.assertIn('<loc>%s%s</loc>' % (site['origin'], path), xml)
        play = site['retr0bit']['apps'][0]['play']
        for f in ('llms.txt', 'llms-full.txt'):
            self.assertIn('Retr0Bit', read(f), f)
            self.assertIn(play, read(f), f)

    def test_app_structured_data(self):
        app = read('retr0bit/minimal-retro-launcher/index.html')
        lds = [json.loads(m) for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', app, re.S)]
        mob = [x for x in lds if x.get('@type') == 'MobileApplication']
        self.assertEqual(len(mob), 1, lds)
        m = mob[0]
        self.assertEqual((m['name'], m['operatingSystem'], m['applicationCategory']),
                         ('Minimal Retro Launcher', 'Android', 'LifestyleApplication'))
        self.assertEqual((m['offers']['price'], m['offers']['priceCurrency']), ('0', 'USD'))
        self.assertEqual(m['url'], 'https://play.google.com/store/apps/details?id=com.retr0bit.minretrolauncher')
        self.assertEqual(m['publisher'], {'@type': 'Organization', 'name': 'Retr0Bit', 'email': 's.w150700@hotmail.com'})
        for p in ARCADE:
            self.assertIn('<meta property="og:image" content="https://saad-dev.com/retr0bit/media/og.jpg">', read(p), p)
        self.assertIn('<meta property="og:url" content="https://saad-dev.com/retr0bit/minimal-retro-launcher/">', app)
        with Image.open(ROOT / 'retr0bit/media/og.jpg') as im:
            self.assertEqual(im.size, (1200, 630))

    def test_start_and_canonical(self):
        app = read('retr0bit/minimal-retro-launcher/index.html')
        self.assertIn('data-start="launcher-video"', app)
        self.assertIn('<link rel="canonical" href="https://saad-dev.com/retr0bit/minimal-retro-launcher/">', app)
        self.assertIn('data-start="street"', read('retr0bit/index.html'))

    def test_links(self):
        for p in ARCADE:
            h = read(p)
            self.assertIn('href="https://play.google.com/store/apps/details?id=com.retr0bit.minretrolauncher"', h)
            self.assertNotIn('com.swasim', h)
            self.assertIn('is under 1 MB to download', h)
            self.assertNotIn('400 KB', h)
            self.assertIn('mailto:s.w150700@hotmail.com', h)
            self.assertIn('href="/retr0bit/minimal-retro-launcher/privacy/"', h)
            self.assertNotRegex(h, r'<a [^>]*href="/(cv|services)')
            self.assertRegex(h, r'(?s)<button id="mute"[^>]*>.*?SOUND ON</button>')

    def test_play_package(self):
        play = 'https://play.google.com/store/apps/details?id=com.retr0bit.minretrolauncher'
        self.assertIn("PLAY_LAUNCHER = '%s'" % play, read('retr0bit/js/machines.js'))
        self.assertIn('"play": "%s"' % play, read('data/site.json'))
        self.assertIn("PLAY = '%s'" % play, read('tools/retr0bit/make_qr.py'))

    def test_forward(self):
        self.assertIn('url=/retr0bit/', read('retrobit/index.html'))

    def test_app_page_is_generated(self):
        site = json.loads(read('data/site.json'))
        self.assertEqual(read(ARCADE[1]), pages.retr0bit_app_page(site, read(ARCADE[0]), site['retr0bit']['apps'][0]))

    def test_no_app_code_shipped(self):
        bad = re.compile(r'SkyRenderer|SolarClock|Paywall|Lockdown|UsageMath|PixelGlyphs|mrl-core|window\.MRL')
        for f in (ROOT / 'retr0bit').rglob('*'):
            if f.suffix in {'.html', '.js', '.css', '.json', '.svg'}:
                self.assertIsNone(bad.search(f.read_text('utf-8')), f)


if __name__ == '__main__':
    unittest.main()


class RpgArt(unittest.TestCase):
    """Machine 1's pixel art, drawn by tools/retr0bit/rpg_art.py."""
    DIR = ROOT / 'retr0bit' / 'assets' / 'rpg'

    def test_tiles(self):
        from PIL import Image
        w, h = Image.open(self.DIR / 'tiles.png').size
        self.assertEqual(w, 256)
        self.assertEqual(h % 16, 0)

    def test_hero(self):
        from PIL import Image
        im = Image.open(self.DIR / 'hero.png').convert('RGB')
        self.assertEqual(im.size, (48, 96))
        self.assertIn((0x20, 0x30, 0x4a), {c for _, c in im.getcolors(10000)})


def probe(path):
    """ffprobe's view of a media file: {'streams': [...], 'format': {...}}."""
    import subprocess
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(path)],
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)


class Media(unittest.TestCase):
    """The promo, the demo recordings and the Play QR (tools/retr0bit/encode_media.sh, record_demo.mjs, make_qr.py)."""
    M = ROOT / 'retr0bit' / 'media'
    D = M / 'demo'
    WEATHER = ['sunny', 'windy', 'fog', 'rain', 'thunder', 'snow', 'smog']
    PALETTES = ['gb', 'amber', 'c64', 'mono', 'plasma']

    def test_every_file_exists(self):
        names = ['promo-16x9.mp4', 'promo-9x16.mp4', 'promo-16x9.webp', 'promo-9x16.webp', 'play-qr.svg']
        demo = (['weather-%s.mp4' % w for w in self.WEATHER] + ['time.webp', 'limit.webp', 'home.webp', 'drawer.mp4']
                + ['palette-%s-%s.webp' % (p, t) for p in self.PALETTES for t in ('light', 'dark')])
        missing = [n for n in names if not (self.M / n).exists()] + [n for n in demo if not (self.D / n).exists()]
        self.assertEqual(missing, [])

    def test_promos(self):
        for name, (w, h) in (('promo-16x9.mp4', (1280, 720)), ('promo-9x16.mp4', (720, 1280))):
            info = probe(self.M / name)
            video = next(s for s in info['streams'] if s['codec_type'] == 'video')
            self.assertEqual((video['width'], video['height']), (w, h), name)
            self.assertAlmostEqual(float(info['format']['duration']), 70, delta=1, msg=name)
            self.assertLessEqual((self.M / name).stat().st_size, 4_000_000, name)

    def test_short_clips_are_small_and_silent(self):
        for name in ['weather-%s.mp4' % w for w in self.WEATHER] + ['drawer.mp4']:
            self.assertLessEqual((self.D / name).stat().st_size, 400_000, name)
            self.assertFalse([s for s in probe(self.D / name)['streams'] if s['codec_type'] == 'audio'], name)

    def test_sprite_strips(self):
        for name in ('time.webp', 'limit.webp'):
            self.assertLessEqual((self.D / name).stat().st_size, 1_200_000, name)
            with Image.open(self.D / name) as im:
                self.assertEqual(im.size[0], 6 * 360, name)

    def test_qr(self):
        svg = (self.M / 'play-qr.svg').read_text()
        self.assertIn('<svg', svg)
        self.assertLessEqual(len(svg.encode()), 20_000)


class Budget(unittest.TestCase):
    """The street's first load (everything before CLICK TO ENTER), three.js from the CDN aside."""

    LIMIT = 1_500_000

    def files(self):
        r = ROOT / 'retr0bit'
        tex = r / 'assets' / 'tex'
        # every texture the street loads: the brief's list, plus facade-glow and paving, which it also uses
        street_tex = [tex / (n + '.png') for n in ('facade', 'facade-glow', 'paving', 'awning', 'storefront-flat')]
        return ([r / 'index.html', r / 'arcade.css', r / 'assets' / 'arcade-street.glb', r / 'assets' / 'lm' / 'street.webp']
                + sorted((r / 'js').glob('*.js')) + street_tex + sorted(tex.glob('logo-*.png'))
                + [ROOT / 'cv' / 'assets' / 'fonts' / ('silkscreen-%d-latin.woff2' % w) for w in (400, 700)])

    def test_street_first_load(self):
        files = self.files()
        for f in files:
            self.assertTrue(f.is_file(), f)
        total = sum(f.stat().st_size for f in files)
        print('\n  street first load: %d bytes in %d files' % (total, len(files)), file=sys.stderr)
        self.assertLessEqual(total, self.LIMIT)
