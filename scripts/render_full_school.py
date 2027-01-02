#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""🏫 full-school.html(코드 드로잉 SVG) → public/miniroom/full-school.jpg (720×1280 · ₩0)

   python3 scripts/gen_full_school.py        # SVG/HTML 생성
   python3 scripts/render_full_school.py     # 720×1280 캡처 → JPEG
"""
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
HTML = ROOT / "scripts/_full-school.html"
OUT = ROOT / "public/miniroom/full-school.jpg"

if not HTML.exists():
    sys.exit("scripts/_full-school.html 이 없습니다 — python3 scripts/gen_full_school.py 먼저 실행하세요")

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 720, "height": 1280}, device_scale_factor=1)
    page.goto(HTML.as_uri(), wait_until="load")
    page.wait_for_timeout(300)
    page.screenshot(path=str(OUT), type="jpeg", quality=92, clip={"x": 0, "y": 0, "width": 720, "height": 1280})
    browser.close()

print(f"✅ full-school.jpg 저장 — {round(OUT.stat().st_size / 1024)}KB")
