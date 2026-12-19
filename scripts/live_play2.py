#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""라이브 실검증 2: 로그인 → 프로필 완성 → 게임 완주 → 기록 저장 → 랭킹."""
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright

BASE = 'https://henry88587113-tech.github.io/korean-click-flow/'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QA = os.path.join(ROOT, 'qa')
os.makedirs(QA, exist_ok=True)
banks = json.load(open(os.path.join(ROOT, 'src/api/content/banks.json'), encoding='utf-8'))
SENTENCES = {s['sentence']: s['key'] for lv in banks['sentences'].values() for s in lv}

EMAIL = os.environ.get('MALMUNCLICK_QA_EMAIL', '')
PASSWORD = os.environ.get('MALMUNCLICK_QA_PASSWORD', '')
PHOTO = os.path.join(QA, 'profile-photo.png')


async def main():
    logs, errors = [], []
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        page = await ctx.new_page()
        page.on('console', lambda m: errors.append(m.text[:300]) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append('pageerror ' + str(e)[:300]))

        await page.goto(BASE + '#/login', wait_until='load', timeout=60000)
        await page.wait_for_timeout(2500)
        inputs = page.locator('input')
        await inputs.nth(0).fill(EMAIL)
        await inputs.nth(1).fill(PASSWORD)
        await page.get_by_role('button', name=re.compile('로그인|Log in')).last.click()
        await page.wait_for_timeout(4500)
        logs.append({'step': 'login', 'url': page.url})

        logs.append({'step': 'profile', 'note': '프로필은 Firestore에 미리 시드됨(생성 모달 생략)'})

        # 빈칸 게임 10문제
        await page.goto(BASE + '#/games/fill-blank/beginner', wait_until='load', timeout=60000)
        await page.wait_for_timeout(4500)
        body = await page.inner_text('body')
        logs.append({'step': 'game-start', 'text': body[:160].replace('\n', ' | ')})

        for q in range(12):
            txt = await page.inner_text('body')
            if '결과' in txt[:200] or '수고' in txt:
                break
            prompt = ''
            for line in txt.split('\n'):
                if '___' in line or '( )' in line:
                    prompt = line.strip()
                    break
            target = None
            norm_prompt = prompt.replace(' ', '')
            for sentence, key in SENTENCES.items():
                pattern = sentence.replace(key, '___', 1).replace(' ', '')
                if norm_prompt and norm_prompt == pattern:
                    target = key
                    break
            clicked = False
            buttons = page.locator('button')
            n = await buttons.count()
            for i in range(n):
                el = buttons.nth(i)
                label = (await el.inner_text()).strip()
                if target and label == target:
                    await el.click()
                    clicked = True
                    break
            if not clicked:
                # 정답 미탐지 시 아무 보기나
                for i in range(n):
                    label = (await buttons.nth(i).inner_text()).strip()
                    if label and len(label) <= 10 and label not in ('다음', '나가기', 'Next', 'Exit'):
                        await buttons.nth(i).click()
                        clicked = True
                        break
            await page.wait_for_timeout(1500)
            for name in ['다음', 'Next']:
                nb = page.get_by_role('button', name=re.compile('^' + name))
                if await nb.count():
                    try:
                        await nb.last.click()
                        break
                    except Exception:
                        pass
            await page.wait_for_timeout(1500)

        await page.wait_for_timeout(2500)
        txt = await page.inner_text('body')
        logs.append({'step': 'game-end', 'text': txt[:400].replace('\n', ' | ')})
        await page.screenshot(path=os.path.join(QA, 'live2-fillblank-end.png'))

        await page.goto(BASE + '#/my-learning', wait_until='load', timeout=60000)
        await page.wait_for_timeout(4500)
        my = await page.inner_text('body')
        logs.append({'step': 'my-learning', 'text': my[:500].replace('\n', ' | ')})
        await page.screenshot(path=os.path.join(QA, 'live2-my-learning.png'))

        await page.goto(BASE + '#/rankings', wait_until='load', timeout=60000)
        await page.wait_for_timeout(4000)
        logs.append({'step': 'rankings', 'text': (await page.inner_text('body'))[:400].replace('\n', ' | ')})
        await page.screenshot(path=os.path.join(QA, 'live2-rankings.png'))

        await browser.close()

    print(json.dumps(logs, ensure_ascii=False, indent=1))
    print('ERRORS', json.dumps(errors[:8], ensure_ascii=False))

asyncio.run(main())
