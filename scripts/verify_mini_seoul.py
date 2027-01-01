#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""🏙️ 미니 서울 (Mini Seoul) v1.3.0 라이브/로컬 검증 + 필수 캡처 6장 + GIF

사용:
  python3 scripts/verify_mini_seoul.py --base http://127.0.0.1:8899/ --out /workspace/downloads/mini-seoul-v130-20270102
  python3 scripts/verify_mini_seoul.py --base https://malmoonclick.com/ --out /workspace/downloads/mini-seoul-v130-20270102

검사 항목 (390×844 · 390×680):
  · 콘솔 오류·페이지 오류 0 · 가로 넘침 0
  · 홈 간판 버튼 · 마을 강아지 따라오기(0.35초 지연)·탭 팝업 · 강아지샵 입양/간식/동행 · 소품가게 사고팔기 · 내 방 강아지 동행
  · /mini-seoul/ 단독 엔트리(→ #/town · manifest 200 JSON) · [앱 설치] 모달
  · 필수 캡처 6장 + puppy-follow-demo.gif
"""
import argparse
import asyncio
import json
import os
import sys
from PIL import Image
from playwright.async_api import async_playwright

STATE = {
    "v": 1,
    "rice": 150,
    "lifetime": 150,
    "owned": ["plant", "cushion", "ramen"],
    "placed": [{"id": "plant", "x": 20, "y": 64}, {"id": "cushion", "x": 27, "y": 85}, {"id": "ramen", "x": 33, "y": 77}],
    "message": "미니 서울 산책 중! 🐶",
    "char": "char-hanbok",
    "guestbooks": {},
    "cheers": {},
    "streak": 2,
    "lastAttendDay": None,
    "quizDay": None,
    "quizCount": 0,
    "visited": [],
    "townLog": [],
    "pets": ["maltese"],
    "activePet": "maltese",
    "petSnackCount": 2,
    "inventory": {"mug": 1},
    "ownedProps": ["mug"],
}

INIT = """
(() => {
  try {
    if (location.origin === 'null') return;
    localStorage.setItem('kcf_miniroom_v1', %s);
    localStorage.setItem('kcf_town_hint_v1', '1');
    localStorage.setItem('kcf_miniroom_sound_v1', '1');
    localStorage.setItem('malmoonclick_lang_v1', 'ko');
  } catch (e) {}
})();
""" % json.dumps(json.dumps(STATE, ensure_ascii=False), ensure_ascii=False)


def abs_url(base, path):
    return base.rstrip("/") + "/" + path.lstrip("/")


async def new_ctx(browser, w, h):
    ctx = await browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ko-KR")
    await ctx.add_init_script(INIT)
    return ctx


async def watch(page, errors, tag):
    page.on("console", lambda m: errors.append(f"[{tag}] console: {m.text[:220]}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"[{tag}] pageerror: {str(e)[:220]}"))


async def overflow(page):
    return await page.evaluate("() => ({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--gif", default="")
    args = ap.parse_args()
    base, out = args.base, args.out
    os.makedirs(out, exist_ok=True)
    results = {}
    errors = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])

        # ─────────────────────────── 390×844 ───────────────────────────
        ctx = await new_ctx(browser, 390, 844)
        page = await ctx.new_page()
        await watch(page, errors, "390x844")

        # 1) 홈 — 미니 서울 간판 버튼
        await page.goto(abs_url(base, ""), wait_until="load", timeout=90000)
        await page.wait_for_selector('[data-testid="catch-mini-seoul-btn"]', timeout=30000)
        await page.wait_for_timeout(900)
        await page.screenshot(path=os.path.join(out, "01-home-banner-390.png"))
        results["home"] = {
            "bannerVisible": await page.locator('[data-testid="catch-mini-seoul-btn"]').is_visible(),
            "bannerText": (await page.locator('[data-testid="catch-mini-seoul-btn"]').inner_text()).replace("\n", " | "),
            "overflow": await overflow(page),
        }

        # 2) 마을 — 강아지 따라오기 + 탭
        await page.goto(abs_url(base, "#/town"), wait_until="load", timeout=90000)
        await page.wait_for_selector('[data-testid="town-stage"]', timeout=30000)
        await page.wait_for_timeout(1200)
        has_pet = await page.locator('[data-testid="town-pet"]').count()
        results["town"] = {"petRendered": has_pet, "title": (await page.locator('[data-testid="town-title"]').inner_text()).strip()}
        await page.wait_for_timeout(100)
        # 오른쪽 + 아래로 걸어서 강아지가 0.35초 지연으로 따라오는 모습
        await page.keyboard.down("ArrowRight")
        await page.wait_for_timeout(520)
        await page.keyboard.up("ArrowRight")
        await page.keyboard.down("ArrowUp")
        await page.wait_for_timeout(260)
        owner_mid = await page.evaluate("() => { const el = document.querySelector('[data-testid=\"town-character-anchor\"]'); return {x: +el.dataset.charX, y: +el.dataset.charY}; }")
        pet_mid = await page.evaluate("() => { const el = document.querySelector('[data-testid=\"town-pet\"]'); return {x: +el.dataset.petX, y: +el.dataset.petY, moving: el.dataset.petMoving}; }")
        await page.keyboard.up("ArrowUp")
        await page.wait_for_timeout(360)
        await page.keyboard.down("ArrowRight")
        await page.wait_for_timeout(420)
        pet_moving = await page.evaluate("() => document.querySelector('[data-testid=\"town-pet\"]').dataset.petMoving")
        await page.screenshot(path=os.path.join(out, "02-town-with-puppy-390.png"))
        await page.keyboard.up("ArrowRight")
        await page.wait_for_timeout(700)
        owner_end = await page.evaluate("() => { const el = document.querySelector('[data-testid=\"town-character-anchor\"]'); return {x: +el.dataset.charX, y: +el.dataset.charY}; }")
        pet_end = await page.evaluate("() => { const el = document.querySelector('[data-testid=\"town-pet\"]'); return {x: +el.dataset.petX, y: +el.dataset.petY, moving: el.dataset.petMoving}; }")
        results["town"].update({"ownerMid": owner_mid, "petMid": pet_mid, "petMovingDuringWalk": pet_moving, "ownerEnd": owner_end, "petEnd": pet_end, "lagged": pet_mid["x"] != owner_mid["x"] or pet_mid["y"] != owner_mid["y"], "overflow": await overflow(page)})
        # 강아지 탭 → 「멍! 💛」
        await page.locator('[data-testid="town-pet-btn"]').click(force=True)
        await page.wait_for_timeout(200)
        pop = await page.locator('[data-testid="town-pet-pop"]').count()
        pop_text = (await page.locator('[data-testid="town-pet-pop"]').inner_text()).strip() if pop else ""
        results["town"].update({"petPop": pop, "petPopText": pop_text})
        if pop:
            await page.screenshot(path=os.path.join(out, "extra-town-pet-pop-390.png"))

        # 3) 강아지샵 — 입양/간식/동행
        await page.locator('[data-testid="town-badge-petshop"]').click()
        await page.wait_for_selector('[data-testid="town-shop-tabs"]', timeout=15000)
        await page.wait_for_timeout(900)
        results["petshop"] = {"missionTabShown": await page.locator('[data-testid="town-roleplay"]').count(), "insideTitle": (await page.locator('[data-testid="town-inside-title"]').inner_text()).strip()}
        await page.locator('[data-testid="town-shop-tab-store"]').click()
        await page.wait_for_selector('[data-testid="petshop-ui"]', timeout=10000)
        await page.wait_for_timeout(350)
        r0 = await page.evaluate("() => JSON.parse(localStorage.getItem('kcf_miniroom_v1'))")
        await page.locator('[data-testid="petshop-adopt-chihuahua"]').click()
        await page.wait_for_timeout(350)
        await page.locator('[data-testid="petshop-walk-chihuahua"]').click()
        await page.wait_for_timeout(250)
        await page.locator('[data-testid="petshop-buy-snack"]').click()
        await page.wait_for_timeout(250)
        r1 = await page.evaluate("() => JSON.parse(localStorage.getItem('kcf_miniroom_v1'))")
        await page.screenshot(path=os.path.join(out, "03-petshop-390.png"))
        results["petshop"].update({
            "before": {"rice": r0["rice"], "pets": r0["pets"], "activePet": r0["activePet"], "snack": r0["petSnackCount"]},
            "after": {"rice": r1["rice"], "pets": r1["pets"], "activePet": r1["activePet"], "snack": r1["petSnackCount"]},
            "note": (await page.locator('[data-testid="town-shop-note"]').inner_text()).strip() if await page.locator('[data-testid="town-shop-note"]').count() else "",
            "overflow": await overflow(page),
        })
        # 간식 주기
        await page.locator('[data-testid="petshop-feed-snack"]').click()
        await page.wait_for_timeout(250)
        r2 = await page.evaluate("() => JSON.parse(localStorage.getItem('kcf_miniroom_v1'))")
        results["petshop"]["afterFeedSnack"] = r2["petSnackCount"]

        # 4) 소품가게 — 사고팔기
        await page.locator('[data-testid="town-inside-exit"]').click()
        await page.wait_for_selector('[data-testid="town-stage"]', timeout=15000)
        await page.wait_for_timeout(1000)
        await page.locator('[data-testid="town-badge-propstore"]').click()
        await page.wait_for_selector('[data-testid="town-shop-tabs"]', timeout=15000)
        await page.wait_for_timeout(900)
        await page.locator('[data-testid="town-shop-tab-store"]').click()
        await page.wait_for_selector('[data-testid="propstore-ui"]', timeout=10000)
        await page.wait_for_timeout(300)
        p0 = await page.evaluate("() => JSON.parse(localStorage.getItem('kcf_miniroom_v1'))")
        await page.locator('[data-testid="prop-buy-keyring"]').click()
        await page.wait_for_timeout(300)
        await page.locator('[data-testid="prop-sell-mug"]').click()
        await page.wait_for_timeout(300)
        p1 = await page.evaluate("() => JSON.parse(localStorage.getItem('kcf_miniroom_v1'))")
        await page.screenshot(path=os.path.join(out, "04-propstore-buysell-390.png"))
        results["propstore"] = {
            "before": {"rice": p0["rice"], "inventory": p0["inventory"], "ownedProps": p0["ownedProps"]},
            "after": {"rice": p1["rice"], "inventory": p1["inventory"], "ownedProps": p1["ownedProps"]},
            "note": (await page.locator('[data-testid="town-shop-note"]').inner_text()).strip() if await page.locator('[data-testid="town-shop-note"]').count() else "",
            "overflow": await overflow(page),
        }

        # 5) 내 방 — 강아지 동행
        await page.goto(abs_url(base, "#/miniroom"), wait_until="load", timeout=90000)
        await page.wait_for_selector('[data-testid="miniroom-stage"]', timeout=30000)
        await page.wait_for_timeout(900)
        pet_in_room = await page.locator('[data-testid="miniroom-pet"]').count()
        # 오픈된 바닥(앞쪽 가운데)으로 걸어가 강아지가 따라오는 모습을 확인 (걸는 동안: 주인 뒤따라옴)
        await page.keyboard.down("ArrowRight")
        await page.wait_for_timeout(430)
        moving = await page.evaluate("() => document.querySelector('[data-testid=\"miniroom-pet\"]')?.dataset.petMoving")
        await page.keyboard.up("ArrowRight")
        await page.wait_for_timeout(140)
        await page.keyboard.down("ArrowDown")
        await page.wait_for_timeout(240)
        await page.keyboard.up("ArrowDown")
        # 멈추면 강아지가 주인 옆에 앉을 때까지(0.35초 지연 + 이동) 기다렸다가 확인·캡처
        await page.wait_for_timeout(900)
        await page.screenshot(path=os.path.join(out, "05-miniroom-with-puppy-390.png"))
        m_owner = await page.evaluate("() => { const el = document.querySelector('[data-testid=\"miniroom-character-anchor\"]'); return {x: +el.dataset.charX, y: +el.dataset.charY}; }")
        m_pet = await page.evaluate("() => { const el = document.querySelector('[data-testid=\"miniroom-pet\"]'); return el ? {x: +el.dataset.petX, y: +el.dataset.petY, moving: el.dataset.petMoving} : null; }")
        results["miniroom"] = {"petRendered": pet_in_room, "petMovingDuringWalk": moving, "owner": m_owner, "petAfter": m_pet, "settledBesideOwner": bool(m_pet) and (abs(m_pet["x"] - m_owner["x"]) > 2 or abs(m_pet["y"] - m_owner["y"]) > 2), "title": (await page.locator('[data-testid="miniroom-title"]').inner_text()).strip(), "overflow": await overflow(page)}
        # 내 방 강아지 탭
        await page.locator('[data-testid="miniroom-pet-btn"]').click()
        await page.wait_for_timeout(220)
        results["miniroom"]["petPopText"] = (await page.locator('[data-testid="miniroom-pet-pop"]').inner_text()).strip() if await page.locator('[data-testid="miniroom-pet-pop"]').count() else ""
        if results["miniroom"]["petPopText"]:
            await page.screenshot(path=os.path.join(out, "extra-miniroom-pet-pop-390.png"))

        # 6) /mini-seoul/ 단독 엔트리 + 앱 설치 모달
        page2 = await ctx.new_page()
        await watch(page2, errors, "mini-seoul")
        await page2.goto(abs_url(base, "mini-seoul/"), wait_until="load", timeout=90000)
        await page2.wait_for_selector('[data-testid="town-page"]', timeout=30000)
        await page2.wait_for_timeout(1200)
        entry = {
            "url": page2.url,
            "hash": await page2.evaluate("() => location.hash"),
            "title": await page2.title(),
            "manifestHref": await page2.evaluate("() => { const l = document.querySelector('link[rel=\"manifest\"]'); return l ? l.href : null; }"),
            "theme": await page2.evaluate("() => { const m = document.querySelector('meta[name=\"theme-color\"]'); return m ? m.content : null; }"),
            "overflow": await overflow(page2),
        }
        resp = await page2.request.get(abs_url(base, "mini-seoul/manifest.json"))
        entry["manifestStatus"] = resp.status
        try:
            mj = await resp.json()
            entry["manifestName"] = mj.get("name")
            entry["manifestStart"] = mj.get("start_url")
            entry["manifestScope"] = mj.get("scope")
            entry["manifestDisplay"] = mj.get("display")
        except Exception as e:
            entry["manifestError"] = str(e)
        ic = await page2.request.get(abs_url(base, "mini-seoul/icon-192.png"))
        ic2 = await page2.request.get(abs_url(base, "mini-seoul/icon-512.png"))
        entry["icon192"] = ic.status
        entry["icon512"] = ic2.status
        # 설치 버튼 → 모달
        await page2.locator('[data-testid="mini-seoul-install-btn"]').first.click()
        await page2.wait_for_timeout(400)
        modal = await page2.locator('[data-testid="mini-seoul-install-modal"]').count()
        entry["installModal"] = modal
        entry["installModalKind"] = await page2.evaluate("() => document.querySelector('[data-testid=\"mini-seoul-install-modal\"]')?.dataset.kind || ''") if modal else ""
        if modal:
            await page2.screenshot(path=os.path.join(out, "extra-install-modal-390.png"))
            await page2.locator('[data-testid="mini-seoul-install-close"]').click()
        results["miniSeoulEntry"] = entry

        # 7) GIF — 강아지가 주인을 따라 걷는 모습 (마을 무대 일부 크롭)
        if args.gif:
            await page.goto(abs_url(base, "#/town"), wait_until="load", timeout=90000)
            await page.wait_for_selector('[data-testid="town-stage"]', timeout=30000)
            await page.wait_for_timeout(1000)
            box = await page.locator('[data-testid="town-stage"]').bounding_box()
            clip = {"x": box["x"] + box["width"] * 0.14, "y": box["y"] + box["height"] * 0.5, "width": box["width"] * 0.5, "height": box["height"] * 0.47}
            frames = []
            tmpdir = os.path.join(out, "_gif_frames")
            os.makedirs(tmpdir, exist_ok=True)
            # 왼쪽 빈 길 → 위쪽 길로 걸으며 말티즈가 0.35초 뒤따라오는 장면
            moves = [("ArrowLeft", 980), ("ArrowUp", 1000), ("ArrowRight", 360)]
            idx = 0
            for key, ms in moves:
                await page.keyboard.down(key)
                steps = max(3, ms // 115)
                for _ in range(steps):
                    await page.wait_for_timeout(115)
                    fp = os.path.join(tmpdir, f"f{idx:02d}.png")
                    await page.screenshot(path=fp, clip=clip)
                    frames.append(fp)
                    idx += 1
                await page.keyboard.up(key)
            gif_path = args.gif
            imgs = [Image.open(f).convert("RGB").resize((300, int(300 * clip["height"] / clip["width"]))) for f in frames]
            imgs[0].save(gif_path, save_all=True, append_images=imgs[1:], duration=100, loop=0, optimize=True)
            results["gif"] = {"path": gif_path, "frames": len(imgs)}
            for f in frames:
                try:
                    os.remove(f)
                except OSError:
                    pass
            try:
                os.rmdir(tmpdir)
            except OSError:
                pass

        await ctx.close()

        # ─────────────────────────── 390×680 (짧은 폰) ───────────────────────────
        ctx2 = await new_ctx(browser, 390, 680)
        page3 = await ctx2.new_page()
        await watch(page3, errors, "390x680")
        await page3.goto(abs_url(base, "#/town"), wait_until="load", timeout=90000)
        await page3.wait_for_selector('[data-testid="town-badge-petshop"]', timeout=30000)
        await page3.wait_for_timeout(800)
        await page3.locator('[data-testid="town-badge-petshop"]').click()
        await page3.wait_for_selector('[data-testid="town-tabs"], [data-testid="town-shop-tabs"]', timeout=15000)
        await page3.wait_for_timeout(900)
        # 말하기 미션 탭에서 보기 정답 제출 → 결과 카드
        await page3.locator('[data-testid="town-fallback-toggle"]').click()
        await page3.wait_for_selector('[data-testid="town-choice-0"]', timeout=8000)
        await page3.locator('[data-testid="town-choice-0"]').click()
        await page3.wait_for_selector('[data-testid="town-result"]', timeout=8000)
        await page3.wait_for_timeout(450)
        rects = await page3.evaluate("""() => {
          const r = (s) => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return {top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), h: Math.round(b.height)}; };
          return {
            vh: window.innerHeight, vw: window.innerWidth,
            result: r('[data-testid="town-result"]'),
            npc: r('.kcf-rp-top'),
            tabs: r('[data-testid="town-shop-tabs"]'),
            topbar: r('.kcf-full-top'),
            scrollH: document.documentElement.scrollHeight,
            sw: document.documentElement.scrollWidth,
          };
        }""")
        await page3.screenshot(path=os.path.join(out, "06-petshop-result-390x680.png"))
        overlap = False
        if rects["result"] and rects["npc"]:
            overlap = not (rects["result"]["top"] >= rects["npc"]["bottom"] - 1 or rects["result"]["bottom"] <= rects["npc"]["top"] + 1)
        results["shortPetshopResult"] = {
            "rects": rects,
            "resultVisible": await page3.locator('[data-testid="town-result"]').is_visible(),
            "resultText": (await page3.locator('[data-testid="town-result"]').inner_text()).replace("\n", " | ")[:180],
            "overlapWithNpc": overlap,
            "resultInsideViewport": bool(rects["result"]) and rects["result"]["bottom"] <= rects["vh"] + 1 and rects["result"]["top"] >= 0,
            "overflowX": rects["sw"] > rects["vw"] + 1,
        }
        await ctx2.close()
        await browser.close()

    results["errors"] = errors
    results["errorCount"] = len(errors)
    print(json.dumps(results, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
