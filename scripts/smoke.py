#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""로컬 dist 스모크 테스트 — 홈·게임·교재·모의고사·PWA 설치 안내 + 콘솔 에러 수집.

사용: python3 scripts/smoke.py [base_url]
기본 base_url 은 http://127.0.0.1:4173/
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4173/'
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'qa')
os.makedirs(OUT, exist_ok=True)

ROUTES = [
    ('home', ''),
    ('games', '#/games'),
    ('typing-intro', '#/games/typing'),
    ('typing-beginner', '#/games/typing/beginner'),
    ('fill-blank', '#/games/fill-blank/beginner'),
    ('sentence-order', '#/games/sentence-order/beginner'),
    ('tikitaka', '#/games/tikitaka/beginner'),
    ('listening', '#/games/listening/beginner'),
    ('dictation', '#/games/listening-dictation/beginner'),
    ('verb-typing', '#/games/verb-typing/beginner'),
    ('wrong-sentence', '#/games/wrong-sentence/beginner'),
    ('word-match', '#/games/word-match/beginner'),
    ('word-puzzle', '#/games/word-puzzle/beginner'),
    ('sentence-transform', '#/games/sentence-transform/beginner'),
    ('image-word', '#/games/image-word-typing/beginner'),
    ('textbooks', '#/textbooks'),
    ('textbook-read', '#/textbooks/korean-basics-1/read'),
    ('exams', '#/korean-exams'),
    ('exam-trial', '#/korean-exams/kcf-exam-1/trial'),
    ('notices', '#/notices'),
    ('tv', '#/tv'),
    ('rankings', '#/rankings'),
    ('login', '#/login'),
    ('register', '#/register'),
]


async def main():
    report = {'routes': [], 'console': [], 'failed_requests': []}
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        page = await ctx.new_page()
        page.on('console', lambda m: report['console'].append({'type': m.type, 'text': m.text[:400]}) if m.type in ('error', 'warning') else None)
        page.on('pageerror', lambda e: report['console'].append({'type': 'pageerror', 'text': str(e)[:400]}))
        page.on('requestfailed', lambda r: report['failed_requests'].append({'url': r.url[:200], 'err': (r.failure or '')}))

        for name, route in ROUTES:
            before = len(report['console'])
            try:
                await page.goto(BASE + route, wait_until='load', timeout=45000)
                await page.wait_for_timeout(3500)
                text = await page.evaluate("() => document.body.innerText.slice(0, 400)")
                shot = os.path.join(OUT, f'{name}.png')
                await page.screenshot(path=shot, full_page=False)
                report['routes'].append({
                    'name': name, 'route': route, 'shot': os.path.basename(shot),
                    'text': text.replace('\n', ' | ')[:260],
                    'new_console': report['console'][before:][:5],
                })
            except Exception as e:
                report['routes'].append({'name': name, 'route': route, 'error': str(e)[:300]})

        # 데스크톱 홈
        desk = await browser.new_context(viewport={'width': 1366, 'height': 900}, device_scale_factor=1)
        dpage = await desk.new_page()
        await dpage.goto(BASE, wait_until='load', timeout=45000)
        await dpage.wait_for_timeout(2500)
        await dpage.screenshot(path=os.path.join(OUT, 'home-desktop.png'))

        await browser.close()

    with open(os.path.join(OUT, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=1)

    print('--- routes ---')
    for r in report['routes']:
        print(r['name'], '|', r.get('error') or r.get('text', '')[:120])
    print('--- console errors ---')
    for c in report['console'][:25]:
        print(c['type'], ':', c['text'][:200])
    print('--- failed requests ---', len(report['failed_requests']))
    for fr in report['failed_requests'][:10]:
        print(fr)

asyncio.run(main())
