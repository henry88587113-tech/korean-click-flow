#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""라이브 실검증 4: 모의고사 체험 채점, 회원 단어매칭 시작."""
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

        await page.goto(BASE + '#/login', wait_until='load', timeout=60000)
        await page.wait_for_timeout(2500)
        await page.locator('input').nth(0).fill(EMAIL)
        await page.locator('input').nth(1).fill(PASSWORD)
        await page.get_by_role('button', name=re.compile('로그인|Log in')).last.click()
        await page.wait_for_timeout(4000)

        await page.goto(BASE + '#/korean-exams/kcf-exam-1/trial', wait_until='load', timeout=60000)
        await page.wait_for_timeout(6000)
        out['trial'] = (await page.inner_text('body'))[:200].replace('\n', ' | ')
        await page.screenshot(path=os.path.join(QA, 'live4-exam-paper.png'))

        # 답안지 탭에서 ①~④ 버튼을 문항별로 클릭 (첫 번째 보기)
        answered = 0
        for q in range(20):
            try:
                await page.locator('button', has_text='①').first.click(timeout=2000)
                answered += 1
            except Exception:
                pass
            nxt = page.get_by_role('button', name=re.compile('다음|Next'))
            if await nxt.count():
                try:
                    await nxt.first.click(timeout=1500)
                except Exception:
                    pass
            await page.wait_for_timeout(250)
        out['answered'] = answered
        await page.screenshot(path=os.path.join(QA, 'live4-exam-answered.png'))

        # 제출
        try:
            await page.get_by_role('button', name=re.compile('시험 제출|제출')).first.click(timeout=3000)
            await page.wait_for_timeout(800)
            await page.get_by_role('button', name=re.compile('최종 제출')).first.click(timeout=3000)
        except Exception as e:
            out['submit_error'] = str(e)[:120]
        await page.wait_for_timeout(4000)
        out['result'] = (await page.inner_text('body'))[:500].replace('\n', ' | ')
        await page.screenshot(path=os.path.join(QA, 'live4-exam-result.png'))

        # 회원 전용 게임
        await page.goto(BASE + '#/games/word-match/beginner', wait_until='load', timeout=60000)
        await page.wait_for_timeout(5000)
        out['word_match'] = (await page.inner_text('body'))[:220].replace('\n', ' | ')
        await page.screenshot(path=os.path.join(QA, 'live4-word-match.png'))

        await browser.close()

    print(json.dumps(out, ensure_ascii=False, indent=1))
    print('ERRORS', json.dumps(errors[:8], ensure_ascii=False))

asyncio.run(main())
