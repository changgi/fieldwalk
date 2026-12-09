#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""공유 카드(og.png 1200×630)를 만든다. 표본 6지점의 실제 좌표로 경로를 그린다.
실행: python3 scripts/make_og.py
"""
from __future__ import annotations

import pathlib

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[1]

FONT_SANS = ["/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf", "/usr/share/fonts/truetype/nanum/NanumGothic.ttf"]
FONT_SANS_B = ["/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Bold.otf", "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf", "/usr/share/fonts/truetype/nanum/NanumGothicBold.ttf"]
FONT_SERIF_B = ["/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Bold.otf", "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.otf", "/usr/share/fonts/truetype/nanum/NanumMyeongjoBold.ttf"]
FONT_MONO = ["/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"]

PAPER = (244, 241, 230)
CARD = (255, 253, 247)
INK = (26, 36, 29)
INK2 = (43, 54, 46)
MUT = (74, 86, 77)
FAINT = (95, 90, 76)
RULE = (213, 208, 191)
FOREST = (36, 59, 47)
SIGNAL = (143, 66, 39)
OK = (47, 107, 74)

PLACES = {
    "국립중앙도서관": (37.4979, 127.0049),
    "국회도서관": (37.5317, 126.9140),
    "국가기록원": (37.5650, 126.9300),
    "서울역사박물관": (37.5704, 126.9705),
    "대한민국역사박물관": (37.5759, 126.9737),
    "서울기록원": (37.6100, 126.9290),
}
ORDER = ["국립중앙도서관", "국회도서관", "국가기록원", "서울역사박물관", "대한민국역사박물관", "서울기록원"]


def _font(paths, size):
    for p in paths:
        if pathlib.Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except OSError:
                continue
    return ImageFont.load_default()


def sans(size): return _font(FONT_SANS, size)
def sans_b(size): return _font(FONT_SANS_B, size)
def serif_b(size): return _font(FONT_SERIF_B, size)
def mono(size): return _font(FONT_MONO, size)


def og_card() -> None:
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    for x in range(0, W, 40):
        d.line([x, 0, x, H], fill=(237, 233, 221), width=1)
    for y in range(0, H, 40):
        d.line([0, y, W, y], fill=(237, 233, 221), width=1)
    d.rectangle([0, 0, W, 10], fill=FOREST)

    d.rounded_rectangle([64, 54, 118, 108], radius=12, fill=FOREST)
    d.text((73, 70), "FW", font=mono(24), fill=(243, 245, 240))
    d.text((132, 62), "Fieldwalk", font=sans_b(30), fill=INK)
    d.text((132, 96), "답사 경로 설계", font=sans(20), fill=MUT)

    d.text((64, 166), "답사 하루의", font=serif_b(58), fill=INK)
    d.text((64, 236), "순서", font=serif_b(58), fill=SIGNAL)
    d.line([64, 314, 210, 314], fill=SIGNAL, width=5)
    d.text((64, 334), "6곳 · 2일 · 23.1km · 대중교통", font=sans(22), fill=INK2)
    d.text((64, 376), "순서 · 거리 · 방위 · 이동 시간 · 하루 일정", font=sans(18), fill=MUT)

    # 지도 카드
    x0, y0, x1, y1 = 640, 128, 1140, 520
    d.rounded_rectangle([x0, y0, x1, y1], radius=16, fill=CARD, outline=RULE, width=2)
    d.text((x0 + 18, y0 + 12), "경로 도해 · 순서대로", font=sans_b(15), fill=INK)

    lat0, lat1 = 37.4850, 37.6200
    lng0, lng1 = 126.9000, 127.0150
    pad = 34
    def proj(name):
        la, ln = PLACES[name]
        px = x0 + pad + (ln - lng0) / (lng1 - lng0) * ((x1 - x0) - pad * 2)
        py = y1 - pad - (la - lat0) / (lat1 - lat0) * ((y1 - y0) - pad * 2 - 26)
        return px, py

    pts = [proj(n) for n in ORDER]
    for i in range(len(pts) - 1):
        d.line([pts[i], pts[i + 1]], fill=SIGNAL, width=3)
    for i, (px, py) in enumerate(pts):
        d.ellipse([px - 13, py - 13, px + 13, py + 13], fill=FOREST, outline=CARD, width=2)
        label = str(i + 1)
        tw = d.textlength(label, font=mono(12))
        d.text((px - tw / 2, py - 7), label, font=mono(12), fill=(255, 253, 247))

    d.text((x0 + 18, y1 - 26), "축척 1px ≈ 0.02km · N ↑", font=mono(11), fill=FAINT)

    d.text((64, 470), "changgi.github.io/fieldwalk", font=mono(18), fill=FOREST)
    d.text((64, 512), "직선거리 + 우회계수 1.35 · 개관 시간은 사람이 확인", font=sans(15), fill=MUT)

    img.save(ROOT / "og.png", optimize=True)
    print("og.png", (ROOT / "og.png").stat().st_size, "bytes")


if __name__ == "__main__":
    og_card()
