#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""라이브 실검증: 로그인 → 빈칸 게임 완주 → 기록 저장 → 랭킹 확인.

실행: python3 scripts/live_play.py
"""
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright

BASE = 'https://henry88587113-tech.github.io/korean-click-flow/'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QA = os.path.join(ROOT, 'qa')
os.makedirs(QA, exist_ok=True)
banks = json.load(open(os.path.join(ROOT, 'src/api/content/banks.json'), encoding='utf-8'))
KEY_BY_SENTENCE = {s['sentence']: s['key'] for lv in banks['sentences'].values() for s in lv}

EMAIL = os.environ.get('MALMUNCLICK_QA_EMAIL', '')
PASSWORD = os.environ.get('MALMUNCLICK_QA_PASSWORD', '')


async def main():
    logs, errors = [], []
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        page = await ctx.new_page()
        page.on('console', lambda m: errors.append(m.text[:300]) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append('pageerror ' + str(e)[:300]))

        # 1) 로그인
        await page.goto(BASE + '#/login', wait_until='load', timeout=60000)
        await page.wait_for_timeout(2500)
        inputs = page.locator('input')
        await inputs.nth(0).fill(EMAIL)
        await inputs.nth(1).fill(PASSWORD)
        await page.get_by_role('button', name=re.compile('로그인|Log in|Sign in')).last.click()
        await page.wait_for_timeout(5000)
        logs.append({'step': 'login', 'url': page.url, 'text': (await page.inner_text('body'))[:160].replace('\n', ' | ')})

        # 2) 빈칸 게임
        await page.goto(BASE + '#/games/fill-blank/beginner', wait_until='load', timeout=60000)
        await page.wait_for_timeout(4000)
        # 프로필 게이트가 뜨면 게임 목록으로
        body = await page.inner_text('body')
        if '프로필을 먼저 완성' in body:
            await page.goto(BASE + '#/games/typing/beginner', wait_until='load', timeout=60000)
            await page.wait_for_timeout(3500)

        answered = 0
        for i in range(12):
            txt = await page.inner_text('body')
            m = re.search(r'([^\n]*안녕[^\n]*|[^\n]*커피[^\n]*|[^\n]*___[^\n]*)', txt)
            # 화면의 문제 문장 + 보기 버튼 읽기
            options = page.locator('button')
            n = await options.count()
            picked = False
            # 정답 단어 계산: 문제 문장에서 ___ 앞뒤를 이용해 원문 문장 매칭
            prompt_line = ''
            for line in txt.split('\n'):
                if '___' in line:
                    prompt_line = line.strip()
                    break
            target_key = None
            if prompt_line:
                for sentence, key in KEY_BY_SENTENCE.items():
                    pattern = re.escape(sentence).replace(re.escape(key), '___', 1)
                    if re.escape(prompt_line) and prompt_line.replace(' ', '') in sentence.replace(key, '___').replace(' ', ''):
                        target_key = key
                        break
            for j in range(n):
                btn = options.nth(j)
                label = (await btn.inner_text()).strip()
                if target_key and label == target_key:
                    await btn.click()
                    picked = True
                    answered += 1
                    break
            if not picked:
                # 정답을 못 찾으면 첫 보기 선택(기록 저장 검증이 목적)
                for j in range(n):
                    label = (await options.nth(j).inner_text()).strip()
                    if 0 < len(label) <= 12 and '다음' not in label and '나가기' not in label and 'Hint' not in label:
                        await options.nth(j).click()
                        answered += 1
                        break
            await page.wait_for_timeout(1400)
            # 다음 문제로
            for name in ['다음', 'Next', '다음 문제']:
                btn = page.get_by_role('button', name=re.compile(name))
                if await btn.count():
                    try:
                        await btn.last.click()
                        break
                    except Exception:
                        pass
            await page.wait_for_timeout(1600)
            if '결과' in (await page.inner_text('body'))[:400]:
                break

        await page.screenshot(path=os.path.join(QA, 'live-fillblank-end.png'))
        logs.append({'step': 'fill_blank', 'answered': answered, 'text': (await page.inner_text('body'))[:300].replace('\n', ' | ')})

        # 3) 마이페이지 학습 기록
        await page.goto(BASE + '#/my-learning', wait_until='load', timeout=60000)
        await page.wait_for_timeout(4000)
        my = await page.inner_text('body')
        logs.append({'step': 'my-learning', 'text': my[:400].replace('\n', ' | ')})
        await page.screenshot(path=os.path.join(QA, 'live-my-learning.png'))

        # 4) 랭킹
        await page.goto(BASE + '#/rankings', wait_until='load', timeout=60000)
        await page.wait_for_timeout(3500)
        rank = await page.inner_text('body')
        logs.append({'step': 'rankings', 'text': rank[:300].replace('\n', ' | ')})
        await page.screenshot(path=os.path.join(QA, 'live-rankings.png'))

        await browser.close()

    print(json.dumps(logs, ensure_ascii=False, indent=1))
    print('ERRORS', json.dumps(errors[:10], ensure_ascii=False))

asyncio.run(main())
