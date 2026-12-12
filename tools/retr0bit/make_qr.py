"""The Play listing's QR code for machine 2's last screen: retr0bit/media/play-qr.svg.

    python3 -m venv tools/retr0bit/.venv && tools/retr0bit/.venv/bin/pip install segno
    tools/retr0bit/.venv/bin/python tools/retr0bit/make_qr.py

Night ink on cream, in the arcade's colours, with a quiet zone of 2 modules (the page frames it).
"""
from pathlib import Path

import segno

ROOT = Path(__file__).resolve().parents[2]
PLAY = 'https://play.google.com/store/apps/details?id=com.retr0bit.minretrolauncher'


def main():
    out = ROOT / 'retr0bit' / 'media' / 'play-qr.svg'
    out.parent.mkdir(parents=True, exist_ok=True)
    segno.make(PLAY, error='m').save(str(out), kind='svg', dark='#141032', light='#fff6e0', border=2, scale=4,
                                     xmldecl=False, svgns=True, title='Minimal Retro Launcher on Google Play')
    print('wrote', out, out.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
