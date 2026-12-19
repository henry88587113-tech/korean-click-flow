#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""라이브 실검증 3: 모의고사 무료 체험 채점 + 회원 단어매칭 게임 + 비회원 타이핑."""
import asyncio, json, os, re
from playwright.async_api import async_playwright

BASE = 'https://henry88587113-tech.github.io/korean-click-flow/'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QA = os.path.join(ROOT, 'qa')
EMAIL, PASSWORD = os.environ.get('MALMUNCLICK_QA_EMAIL', ''), os.environ.get('MALMUNCLICK_QA_PASSWORD', '')


async def main():
    out, errors = {}, []
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        page = await ctx.new_page()
        page.on('console', lambda m: errors.append(m.text[:200]) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append('pageerror ' + str(e)[:200]))

        # 로그인
        await page.goto(BASE + '#/login', wait_until='load', timeout=60000)
        await page.wait_for_timeout(2500)
        await page.locator('input').nth(0).fill(EMAIL)
        await page.locator('input').nth(1).fill(PASSWORD)
        await page.get_by_role('button', name=re.compile('로그인|Log in')).last.click()
        await page.wait_for_timeout(4000)

        # 모의고사 무료 체험
        await page.goto(BASE + '#/korean-exams/kcf-exam-1/trial', wait_until='load', timeout=60000)
        await page.wait_for_timeout(5000)
        out['exam_start'] = (await page.inner_text('body'))[:180].replace('\n', ' | ')
        # 답안지 탭 → 각 문항 첫 보기 선택
        try:
            await page.get_by_role('tab', name=re.compile('답안지')).first.click()
            await page.wait_for_timeout(800)
        except Exception:
            pass
        picked = 0
        rows = page.locator('[data-question-number], .answer-row, button[aria-label*="번"]')
        radios = page.locator('button[role="radio"], [role="radiogroup"] button')
        n = await radios.count()
        for i in range(min(n, 40)):
            try:
                await radios.nth(i).click(timeout=1500)
                picked += 1
            except Exception:
                continue
        out['exam_picked'] = picked
        await page.screenshot(path=os.path.join(QA, 'live3-exam-sheet.png'))
        # 제출
        for label in ['제출', '답안 제출', 'Submit']:
            btn = page.get_by_role('button', name=re.compile(label))
            if await btn.count():
                try:
                    await btn.first.click()
                    break
                except Exception:
                    pass
        await page.wait_for_timeout(1200)
        # 확인 다이얼로그
        for label in ['제출', '확인', '네']:
            btn = page.get_by_role('button', name=re.compile('^' + label))
            if await btn.count():
                try:
                    await btn.last.click()
                    break
                except Exception:
                    pass
        await page.wait_for_timeout(3500)
        out['exam_result'] = (await page.inner_text('body'))[:400].replace('\n', ' | ')
        await page.screenshot(path=os.path.join(QA, 'live3-exam-result.png'))

        # 단어 매칭(회원 전용)
        await page.goto(BASE + '#/games/word-match/beginner', wait_until='load', timeout=60000)
        await page.wait_for_timeout(5000)
        out['word_match'] = (await page.inner_text('body'))[:250].replace('\n', ' | ')
        await page.screenshot(path=os.path.join(QA, 'live3-word-match.png'))

        # 비회원 타이핑 (새 컨텍스트)
        guest = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        gp = await guest.new_page()
        await gp.goto(BASE + '#/games/typing/beginner', wait_until='load', timeout=60000)
        await gp.wait_for_timeout(4500)
        out['guest_typing'] = (await gp.inner_text('body'))[:220].replace('\n', ' | ')
        await gp.screenshot(path=os.path.join(QA, 'live3-guest-typing.png'))

        await browser.close()

    print(json.dumps(out, ensure_ascii=False, indent=1))
    print('ERRORS', json.dumps(errors[:8], ensure_ascii=False))

asyncio.run(main())
