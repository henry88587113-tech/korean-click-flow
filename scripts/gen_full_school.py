#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""🏫 미니 서울 v1.3.2 — 학교 교실 9:16 배경(full-school.jpg) 코드 드로잉 · ₩0
   · 이미지 생성 API·크레딧 0 — SVG 를 코드로 그려 720×1280 으로 래스터화한다.
   · 같은 파스텔 톤(크림 벽 · 민트 칠판 · 벚꽃 창 · 나무 바닥)으로 기존 full-*.jpg 와 이어지게 만들었다.

   쓰는 법
     python3 scripts/gen_full_school.py            # → public/miniroom/full-school.svg + .html
     (그 뒤 scripts/render_full_school.mjs 가 html 을 720×1280 으로 캡처해 full-school.jpg 로 저장)
"""
import pathlib

W, H = 720, 1280

CREAM = "#F8F0E1"
CREAM_D = "#EFE3CE"
WOOD = "#D9B47C"
WOOD_D = "#B98B54"
WOOD_L = "#E8CBA0"
MINT = "#CFE4D2"
BOARD = "#31544A"
BOARD_L = "#3E6759"
SAKURA = "#F7C9D4"
SAKURA_D = "#EFA9B9"
SKY = "#DCEAF3"
GREEN = "#9FC7A8"
CHAIR = "#8FB4D9"
PAPER = "#FFFDF6"
PINK = "#F4B8C4"


KX, KY = 0.72, 0.42


def P(cx, cy, u, v, z=0.0):
    """(u, v) 바닥 좌표(중심 기준) + 높이 z → 화면 좌표 (2:1 아이소메트릭)"""
    return (cx + (u - v) * KX, cy + (u + v) * KY - z)


def poly(*ps):
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in ps)


def shadow(cx, cy, w, d, op=0.16):
    return (
        f'<polygon points="{poly(P(cx, cy, -w / 2, -d / 2), P(cx, cy, w / 2, -d / 2), P(cx, cy, w / 2, d / 2), P(cx, cy, -w / 2, d / 2))}"'
        f' fill="rgba(120,88,48,{op})"/>'
    )


def slab(cx, cy, w, d, h, top, edge, leg="#B98B54", leg_w=7, legs=True):
    """책상·의자 — 얇은 상판 + 네 다리 (아이소메트릭)"""
    out = [shadow(cx, cy, w * 1.06, d * 1.06)]
    if legs:
        for (u, v) in [(-w / 2 + 5, -d / 2 + 5), (w / 2 - 5, -d / 2 + 5), (w / 2 - 5, d / 2 - 5), (-w / 2 + 5, d / 2 - 5)]:
            x, y = P(cx, cy, u, v, h)
            out.append(f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{x:.1f}" y2="{y + h:.1f}" stroke="{leg}" stroke-width="{leg_w}" stroke-linecap="round"/>')
    # 상판 두께(옆면) + 윗면
    a, b, c, e = P(cx, cy, -w / 2, -d / 2, h), P(cx, cy, w / 2, -d / 2, h), P(cx, cy, w / 2, d / 2, h), P(cx, cy, -w / 2, d / 2, h)
    a0, b0, c0, e0 = [(x, y + 7) for (x, y) in (a, b, c, e)]
    out.append(f'<polygon points="{poly(e, c, c0, e0)}" fill="{edge}"/>')
    out.append(f'<polygon points="{poly(a, b, b0, a0)}" fill="{edge}"/>')
    out.append(f'<polygon points="{poly(a, b, c, e)}" fill="{top}" stroke="rgba(120,88,48,0.25)" stroke-width="1.6" stroke-linejoin="round"/>')
    return "".join(out)


def chair(cx, cy, w=64, d=54, seat=30, back=54, face="#A9C7E6", edge="#8FB4D9", leg="#8FA6BE"):
    out = [shadow(cx, cy, w * 1.05, d * 1.05, 0.14)]
    for (u, v) in [(-w / 2 + 5, -d / 2 + 5), (w / 2 - 5, -d / 2 + 5), (w / 2 - 5, d / 2 - 5), (-w / 2 + 5, d / 2 - 5)]:
        x, y = P(cx, cy, u, v, seat)
        out.append(f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{x:.1f}" y2="{y + seat:.1f}" stroke="{leg}" stroke-width="6" stroke-linecap="round"/>')
    a, b = P(cx, cy, -w / 2, -d / 2, seat), P(cx, cy, w / 2, -d / 2, seat)
    c, e = P(cx, cy, w / 2, d / 2, seat), P(cx, cy, -w / 2, d / 2, seat)
    out.append(f'<polygon points="{poly(e, c, (c[0], c[1] + 8), (e[0], e[1] + 8))}" fill="{edge}"/>')
    out.append(f'<polygon points="{poly(a, b, c, e)}" fill="{face}" stroke="rgba(80,110,150,0.35)" stroke-width="1.5" stroke-linejoin="round"/>')
    # 등받이 (뒤쪽 = 위쪽 모서리)
    ba, bb = P(cx, cy, -w / 2, -d / 2, seat + back), P(cx, cy, w / 2, -d / 2, seat + back)
    ba0, bb0 = P(cx, cy, -w / 2, -d / 2, seat), P(cx, cy, w / 2, -d / 2, seat)
    out.append(f'<polygon points="{poly(ba, bb, bb0, ba0)}" fill="{face}" stroke="rgba(80,110,150,0.4)" stroke-width="1.5" stroke-linejoin="round"/>')
    return "".join(out)


def fq(cx, cy, u0, u1, v, z0, z1):
    """앞면(v=고정) 위의 사각형 — 책·서랍칸을 가구 앞면에 정확히 붙일 때"""
    return poly(P(cx, cy, u0, v, z1), P(cx, cy, u1, v, z1), P(cx, cy, u1, v, z0), P(cx, cy, u0, v, z0))


def topq(cx, cy, u0, u1, v0, v1, z):
    return poly(P(cx, cy, u0, v0, z), P(cx, cy, u1, v0, z), P(cx, cy, u1, v1, z), P(cx, cy, u0, v1, z))


def box(cx, cy, w, d, h, top, left, right):
    """책꽂이·신발장 같은 기둥 상자"""
    a, b, c, e = P(cx, cy, -w / 2, -d / 2, h), P(cx, cy, w / 2, -d / 2, h), P(cx, cy, w / 2, d / 2, h), P(cx, cy, -w / 2, d / 2, h)
    a0, b0, c0, e0 = P(cx, cy, -w / 2, -d / 2, 0), P(cx, cy, w / 2, -d / 2, 0), P(cx, cy, w / 2, d / 2, 0), P(cx, cy, -w / 2, d / 2, 0)
    return (
        f'<polygon points="{poly(e, c, c0, e0)}" fill="{left}" stroke="rgba(120,88,48,0.22)" stroke-width="1.6" stroke-linejoin="round"/>'
        f'<polygon points="{poly(a, b, b0, a0)}" fill="{right}" stroke="rgba(120,88,48,0.2)" stroke-width="1.6" stroke-linejoin="round"/>'
        f'<polygon points="{poly(a, b, c, e)}" fill="{top}" stroke="rgba(120,88,48,0.26)" stroke-width="1.8" stroke-linejoin="round"/>'
    )


def rrect(x, y, w, h, r, fill, stroke="none", sw=0, extra=""):
    return (
        f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{r}" ry="{r}" '
        f'fill="{fill}" stroke="{stroke}" stroke-width="{sw}" {extra}/>'
    )


def build_svg():
    p = []
    p.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">')
    p.append(
        f'<defs>'
        f'<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBF5E9"/><stop offset="1" stop-color="{CREAM}"/></linearGradient>'
        f'<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9D3B0"/><stop offset="1" stop-color="#F3E2C6"/></linearGradient>'
        f'<linearGradient id="board" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{BOARD_L}"/><stop offset="1" stop-color="{BOARD}"/></linearGradient>'
        f'<linearGradient id="wallShadow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a6b40" stop-opacity="0.22"/><stop offset="1" stop-color="#8a6b40" stop-opacity="0"/></linearGradient>'
        f'<radialGradient id="vignette" cx="0.5" cy="0.46" r="0.78"><stop offset="0.55" stop-color="#8a6b40" stop-opacity="0"/><stop offset="1" stop-color="#8a6b40" stop-opacity="0.14"/></radialGradient>'
        f'<radialGradient id="sun" cx="0.72" cy="0.18" r="0.55"><stop offset="0" stop-color="#FFF6DC" stop-opacity="0.95"/><stop offset="1" stop-color="#FFF6DC" stop-opacity="0"/></radialGradient>'
        f'<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#8a6b40" flood-opacity="0.18"/></filter>'
        f'</defs>'
    )
    # 벽 + 바닥
    p.append(rrect(0, 0, W, 620, 0, "url(#wall)"))
    p.append(rrect(0, 0, W, 620, 0, "url(#sun)"))
    p.append(f'<rect x="0" y="600" width="{W}" height="40" fill="{CREAM_D}"/>')
    p.append(rrect(0, 620, W, H - 620, 0, "url(#floor)"))
    # 바닥 나뭇결 — 아래로 갈수록 넓게 퍼지는 살짝 원근
    for i in range(1, 11):
        t = i / 11
        y = 620 + (H - 620) * (t ** 1.25)
        inset = 60 * (1 - t)
        p.append(f'<line x1="{inset:.1f}" y1="{y:.1f}" x2="{W - inset:.1f}" y2="{y:.1f}" stroke="rgba(160,120,70,0.16)" stroke-width="2"/>')
    for i in range(1, 7):
        x_top = W * (i / 7)
        p.append(
            f'<line x1="{x_top:.1f}" y1="620" x2="{W / 2 + (x_top - W / 2) * 1.9:.1f}" y2="{H}" stroke="rgba(160,120,70,0.12)" stroke-width="2"/>'
        )
    # 걸레받이 + 벽 아래 은은한 그늘(방 깊이감)
    p.append(f'<rect x="0" y="588" width="{W}" height="14" fill="{WOOD_L}" />')
    p.append(f'<rect x="0" y="602" width="{W}" height="26" fill="url(#wallShadow)"/>')

    # 창문 (오른쪽 벽) — 벚꽃이 보인다
    p.append(rrect(560, 92, 132, 190, 12, SKY, WOOD_D, 7))
    p.append(f'<circle cx="600" cy="150" r="26" fill="{SAKURA}" opacity="0.95"/>')
    p.append(f'<circle cx="640" cy="136" r="30" fill="{SAKURA_D}" opacity="0.9"/>')
    p.append(f'<circle cx="668" cy="180" r="24" fill="{SAKURA}" opacity="0.85"/>')
    p.append(f'<circle cx="620" cy="196" r="18" fill="{SAKURA_D}" opacity="0.7"/>')
    p.append(f'<rect x="626" y="240" width="72" height="34" fill="#E4D9C6"/>')
    p.append(f'<line x1="626" y1="188" x2="698" y2="188" stroke="{WOOD_D}" stroke-width="5"/>')
    p.append(f'<line x1="628" y1="92" x2="628" y2="282" stroke="{WOOD_D}" stroke-width="5"/>')
    p.append(f'<rect x="556" y="86" width="16" height="204" rx="8" fill="#F5E7DC" opacity="0.95"/>')
    p.append(f'<rect x="694" y="86" width="16" height="204" rx="8" fill="#F5E7DC" opacity="0.95"/>')

    # 게시판 (오른쪽 벽) — 아이들 그림
    p.append(rrect(496, 96, 0.1, 0.1, 0, "#00000000"))
    # 게시판 — 아이들 그림과 편지 (빈 벽 채우기)
    p.append(rrect(22, 56, 122, 88, 10, "#F6E5CB", WOOD_D, 6, 'filter="url(#soft)"'))
    p.append(rrect(30, 64, 44, 30, 4, "#FBF6EC", "rgba(150,110,60,0.35)", 1.5))
    p.append(f'<circle cx="44" cy="74" r="6" fill="#F4C542"/>')
    p.append(f'<path d="M34 90 L48 74 L62 90 Z" fill="{GREEN}"/>')
    p.append(rrect(82, 64, 48, 28, 4, "#EAF3F8", "rgba(150,110,60,0.3)", 1.5))
    p.append(f'<rect x="88" y="70" width="8" height="14" rx="2" fill="{CHAIR}"/>')
    p.append(f'<rect x="100" y="66" width="10" height="18" rx="2" fill="{PINK}"/>')
    p.append(f'<rect x="114" y="72" width="10" height="12" rx="2" fill="{GREEN}"/>')
    p.append(rrect(34, 100, 96, 26, 4, "#FBF6EC", "rgba(150,110,60,0.3)", 1.5))
    p.append(f'<line x1="42" y1="108" x2="122" y2="108" stroke="rgba(150,110,60,0.35)" stroke-width="2"/>')
    p.append(f'<line x1="42" y1="118" x2="110" y2="118" stroke="rgba(150,110,60,0.3)" stroke-width="2"/>')

    # 태극기 (오른쪽 위)
    p.append(f'<rect x="512" y="98" width="34" height="118" rx="4" fill="#FBF6EC" stroke="{WOOD_D}" stroke-width="3"/>')
    p.append(f'<circle cx="529" cy="140" r="13" fill="{PINK}"/>')
    p.append(f'<path d="M529 127 a13 13 0 0 1 0 26 a6.5 13 0 0 1 0 -26 z" fill="{CHAIR}"/>')

    # 시계
    p.append(f'<circle cx="86" cy="212" r="46" fill="{PAPER}" stroke="{WOOD_D}" stroke-width="7"/>')
    p.append(f'<circle cx="86" cy="212" r="34" fill="none" stroke="#E7DCC7" stroke-width="2"/>')
    p.append(f'<line x1="86" y1="212" x2="86" y2="190" stroke="#7A5A34" stroke-width="5" stroke-linecap="round"/>')
    p.append(f'<line x1="86" y1="212" x2="104" y2="220" stroke="#7A5A34" stroke-width="4" stroke-linecap="round"/>')
    p.append(f'<circle cx="86" cy="212" r="4" fill="#7A5A34"/>')

    # 칠판
    p.append(rrect(170, 122, 372, 250, 14, WOOD_L, WOOD_D, 10, 'filter="url(#soft)"'))
    p.append(rrect(186, 138, 340, 218, 8, "url(#board)"))
    p.append(rrect(206, 164, 96, 30, 6, "rgba(255,255,255,0.14)"))
    p.append(f'<text x="216" y="187" font-family="Noto Sans CJK KR, sans-serif" font-size="24" font-weight="700" fill="#F3F7F2">안녕하세요</text>')
    p.append(f'<line x1="208" y1="222" x2="440" y2="222" stroke="rgba(255,255,255,0.35)" stroke-width="3"/>')
    p.append(f'<line x1="208" y1="252" x2="392" y2="252" stroke="rgba(255,255,255,0.28)" stroke-width="3"/>')
    p.append(f'<line x1="208" y1="282" x2="424" y2="282" stroke="rgba(255,255,255,0.22)" stroke-width="3"/>')
    p.append(f'<line x1="470" y1="212" x2="500" y2="300" stroke="rgba(255,255,255,0.22)" stroke-width="3"/>')
    p.append(f'<rect x="196" y="356" width="216" height="12" rx="6" fill="{WOOD_D}"/>')
    p.append(rrect(214, 344, 26, 14, 4, "#EFE6D4"))
    p.append(rrect(246, 346, 18, 12, 3, PINK))
    p.append(rrect(270, 344, 24, 14, 4, "#BFD8EA"))

    # 벽면 액자 2개
    p.append(rrect(24, 300, 46, 58, 5, "#FBF6EC", WOOD_D, 4))
    p.append(f'<circle cx="47" cy="320" r="11" fill="{SAKURA}"/>')
    p.append(f'<path d="M30 348 L47 330 L64 348 Z" fill="{GREEN}"/>')
    p.append(rrect(560, 300, 46, 58, 5, "#FBF6EC", WOOD_D, 4))
    p.append(f'<rect x="568" y="308" width="30" height="8" rx="3" fill="{CHAIR}"/>')
    p.append(f'<rect x="568" y="322" width="22" height="8" rx="3" fill="{PINK}"/>')
    p.append(f'<rect x="568" y="336" width="28" height="8" rx="3" fill="{GREEN}"/>')

    # 책꽂이 (왼쪽) — 벽에 붙은 낮은 수납장 + 책 (앞면에 책을 세운다)
    bx, by = 108, 604
    p.append(box(bx, by, 128, 54, 100, "#E8CBA0", "#B98B54", "#D9B47C"))
    book_colors = ["#E9A6A6", "#A8C6E5", "#F0CF98", "#B6D9BC", "#D8B4DA", "#F4B8C4", "#9FC7A8"]
    for row in range(2):
        z0 = 14 + row * 40
        p.append(f'<polygon points="{topq(bx, by, -60, 60, 20, 62, z0)}" fill="#E7C79B" stroke="rgba(120,88,48,0.25)" stroke-width="1.6"/>')
        u = -56
        i = 0
        while u < 46:
            bw = 9 + (i % 3) * 3
            bh = 24 + (i % 4) * 5
            p.append(f'<polygon points="{fq(bx, by, u, u + bw, 27, z0, z0 + bh)}" fill="{book_colors[(i + row) % len(book_colors)]}" stroke="rgba(90,60,30,0.16)" stroke-width="1"/>')
            u += bw + 4
            i += 1
    # 책꽂이 위 화분
    p.append(f'<path d="M116 520 q14 -26 28 -6 q8 20 -12 26 q-20 4 -16 -20 z" fill="{GREEN}"/>')
    p.append(rrect(120, 536, 24, 18, 4, "#E2B48A"))

    # 신발장 (오른쪽) — 칸칸이 문 + 신발
    sx, sy = 620, 606
    p.append(box(sx, sy, 122, 52, 106, "#EDDCC0", "#B98B54", "#D3AB78"))
    for r in range(3):
        for c in range(3):
            u0 = -48 + c * 34
            z1 = 96 - r * 30
            p.append(f'<polygon points="{fq(sx, sy, u0, u0 + 28, 27, z1 - 26, z1)}" fill="#F6EBD8" stroke="rgba(150,110,60,0.45)" stroke-width="1.4"/>')
            p.append(f'<circle cx="{P(sx, sy, u0 + 22, 27, z1 - 13)[0]:.1f}" cy="{P(sx, sy, u0 + 22, 27, z1 - 13)[1]:.1f}" r="2.4" fill="#B98B54"/>')
    p.append(f'<ellipse cx="{sx - 30}" cy="{sy + 8}" rx="15" ry="7" fill="#9CC0DF"/>')
    p.append(f'<ellipse cx="{sx + 24}" cy="{sy + 2}" rx="15" ry="7" fill="{PINK}"/>')

    # 교탁 (선생님 책상) — 상판 + 다리 + 위 소품
    p.append(slab(246, 780, 196, 84, 74, "#FBF1DE", "#D9B47C"))
    p.append(rrect(190, 712, 62, 13, 4, "#E9A6A6"))
    p.append(rrect(196, 700, 50, 12, 4, CHAIR))
    p.append(rrect(202, 688, 40, 12, 4, GREEN))
    p.append(f'<circle cx="300" cy="726" r="14" fill="#E9736F"/>')
    p.append(f'<path d="M300 713 q4 -10 12 -12 q-2 12 -12 12 z" fill="{GREEN}"/>')
    p.append(f'<ellipse cx="332" cy="748" rx="14" ry="8" fill="#E8C463"/>')
    p.append(f'<rect x="328" y="734" width="8" height="12" rx="4" fill="#B98B54"/>')
    p.append(f'<rect x="222" y="752" width="52" height="9" rx="4" fill="#CFE0EF" transform="rotate(-3 196 726)"/>')

    # 학생 책상 4개 (2열 × 2줄) + 의자
    desks = [(404, 856), (568, 892), (232, 930), (386, 1006), (556, 1042), (250, 1090)]
    for (dx, dy) in desks:
        p.append(chair(dx, dy + 70, 60, 50, 28, 56))
        p.append(slab(dx, dy, 146, 66, 60, "#FBF1DE", "#D9B47C"))
        p.append(rrect(dx - 46, dy - 30, 58, 11, 3, PAPER, "rgba(150,110,60,0.35)", 1.2))
        p.append(rrect(dx + 8, dy - 26, 36, 9, 3, "#EFD3B2"))
        p.append(f'<line x1="{dx - 24}" y1="{dy + 6}" x2="{dx + 40}" y2="{dy + 22}" stroke="rgba(255,255,255,0.55)" stroke-width="3"/>')
        # 가방을 책상 옆에
        p.append(f'<ellipse cx="{dx + 92}" cy="{dy + 34}" rx="17" ry="10" fill="#C7A98B"/>')
        p.append(rrect(dx + 76, dy + 6, 30, 26, 8, "#CFA98A", "rgba(140,100,60,0.4)", 1.5))

    # 오른쪽 앞 낮은 책장 + 화분 (빈 바닥 채우기)
    p.append(box(650, 980, 108, 46, 78, "#EDDCBE", "#B98B54", "#D3AB78"))
    for i in range(4):
        p.append(f'<polygon points="{fq(650, 980, -46 + i * 24, -26 + i * 24, 23, 26, 70)}" fill="{book_colors[i % len(book_colors)]}" stroke="rgba(90,60,30,0.18)" stroke-width="1"/>')
    p.append(f'<path d="M612 900 q12 -24 26 -6 q8 18 -12 24 q-18 4 -14 -18 z" fill="{GREEN}"/>')
    p.append(rrect(616, 916, 22, 16, 4, "#E2B48A"))

    # 바닥 깔개
    p.append(f'<path d="M150 1092 L330 1044 L470 1104 L288 1160 Z" fill="#E7C7B4" opacity="0.8"/>')
    p.append(f'<path d="M176 1092 L330 1054 L446 1104 L292 1148 Z" fill="none" stroke="#DDB29A" stroke-width="5"/>')
    # 화분 (앞 왼쪽)
    p.append(f'<ellipse cx="96" cy="1190" rx="44" ry="15" fill="rgba(120,90,50,0.16)"/>')
    p.append(f'<path d="M96 1102 q-46 -14 -38 -60 q32 6 38 60 z" fill="{GREEN}"/>')
    p.append(f'<path d="M96 1108 q44 -20 40 -70 q-38 12 -40 70 z" fill="#8FBE9C"/>')
    p.append(f'<path d="M96 1116 q-10 -46 22 -74 q14 40 -22 74 z" fill="{GREEN}"/>')
    p.append(f'<path d="M60 1128 h72 l-10 62 q-26 12 -52 0 z" fill="#D8A578"/>')
    p.append(f'<rect x="56" y="1116" width="80" height="16" rx="8" fill="#C79063"/>')

    # 벚꽃 가지 (왼쪽 위)
    p.append(f'<path d="M-6 30 q60 18 96 64" stroke="{WOOD_D}" stroke-width="6" fill="none" opacity="0.5"/>')
    for (cx, cy, r) in [(30, 40, 22), (62, 66, 18), (18, 78, 16)]:
        p.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{SAKURA}" opacity="0.75"/>')
    # 따뜻한 비네트 — 그림 네 모서리를 살짝 어둡게 해 방 안쪽에 시선이 모이게
    p.append(f'<rect x="0" y="0" width="{W}" height="{H}" fill="url(#vignette)"/>')
    p.append("</svg>")
    return "".join(p)


HTML = """<!doctype html><html><head><meta charset="utf-8">
<style>html,body{{margin:0;padding:0;background:#F8F0E1;}}svg{{display:block}}</style></head>
<body>{svg}</body></html>"""

if __name__ == "__main__":
    root = pathlib.Path(__file__).resolve().parent.parent
    out = root / "public/miniroom"
    svg = build_svg()
    (out / "full-school.svg").write_text(svg, encoding="utf-8")
    (root / "scripts/_full-school.html").write_text(HTML.format(svg=svg), encoding="utf-8")
    print("wrote", out / "full-school.svg", "and scripts/_full-school.html")
