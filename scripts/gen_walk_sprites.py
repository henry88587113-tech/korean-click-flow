#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""🚶 걷기 스프라이트 시트 생성기 (v1.1.98 · ₩0 · 순수 코드 드로잉)

public/miniroom/sprite-hanbok.png · sprite-hoodie.png 를 만든다.
- 시트: 5열(0=idle, 1~4=걷기 4프레임) × 4행(0=앞/아래, 1=뒤/위, 2=왼쪽, 3=오른쪽)
- 논리 픽셀 32×46 · 4배 확대(128×184/프레임) → 시트 640×736
- 발끝(최하단 줄 y=45)은 모든 프레임에서 같은 지면선에 고정, 다리·팔만 실제로 교대한다.
- 외부 이미지 생성·유료 API 0. 이 스크립트 하나로 같은 결과를 언제든 다시 만들 수 있다.
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "public", "miniroom")
W, H = 32, 46          # 논리 픽셀
COLS, ROWS = 5, 4      # 열: idle + 걷기 4프레임 / 행: down, up, left, right
SCALE = 4              # 저장 배율
GROUND = H - 1         # 지면선(발끝이 닿는 마지막 줄)

# ── 팔레트 (파스텔) ─────────────────────────────────────────────
HANBOK = dict(
    hair=(107, 74, 53, 255), hair_hi=(140, 100, 74, 255), hair_dk=(78, 53, 39, 255),
    skin=(255, 227, 207, 255), skin_sh=(244, 197, 171, 255), blush=(247, 168, 160, 230),
    eye=(59, 42, 32, 255), eye_hi=(255, 255, 255, 255), mouth=(201, 107, 107, 255),
    ribbon=(143, 199, 232, 255), ribbon_dk=(116, 164, 200, 255),
    top=(255, 253, 247, 255), top_sh=(228, 222, 210, 255),
    collar=(169, 205, 236, 255), collar_dk=(127, 168, 204, 255),
    skirt=(183, 215, 238, 255), skirt_sh=(147, 188, 220, 255), skirt_hi=(214, 234, 247, 255),
    shoe=(255, 250, 242, 255), shoe_sh=(212, 190, 168, 255),
)

HOODIE = dict(
    hair=(63, 58, 60, 255), hair_hi=(98, 92, 96, 255), hair_dk=(46, 42, 46, 255),
    skin=(255, 227, 207, 255), skin_sh=(244, 197, 171, 255), blush=(247, 168, 160, 230),
    eye=(59, 42, 32, 255), eye_hi=(255, 255, 255, 255), mouth=(201, 107, 107, 255),
    ribbon=(183, 227, 210, 255), ribbon_dk=(143, 201, 180, 255),
    top=(183, 227, 210, 255), top_sh=(140, 198, 177, 255),
    collar=(140, 198, 177, 255), collar_dk=(112, 168, 148, 255),
    pants=(111, 143, 181, 255), pants_sh=(88, 118, 150, 255), pants_hi=(140, 170, 203, 255),
    shoe=(255, 250, 242, 255), shoe_sh=(212, 190, 168, 255),
)

# 걷기 프레임별 발·팔·몸통 값
#   bob  : 몸통·머리 위아래(px, -1 = 딛는 순간 살짝 올라감)
#   armL : 화면 왼쪽 팔 흔들기(-1=앞으로 나와 짧음, +1=뒤로 빠져 길음)
#   armR : 화면 오른쪽 팔
#   sway : 치맛자락·리본 좌우 흔들림(px)
#   feet : [(x1, x2, lift), ...] 앞/뒤 또는 왼발/오른발 — lift 만큼 지면에서 들린다
FRAMES = {
    0: dict(bob=0, armL=0, armR=0, sway=0,
            feet=[(11, 14, 0), (17, 20, 0)]),
    1: dict(bob=0, armL=-1, armR=1, sway=1,
            feet=[(10, 13, 2), (17, 20, 0)]),
    2: dict(bob=-1, armL=0, armR=0, sway=0,
            feet=[(11, 14, 0), (17, 20, 0)]),
    3: dict(bob=0, armL=1, armR=-1, sway=-1,
            feet=[(11, 14, 0), (18, 21, 2)]),
    4: dict(bob=-1, armL=0, armR=0, sway=0,
            feet=[(11, 14, 1), (17, 20, 0)]),
}
# 옆모습 발 — (x1, x2, lift) 두 개: [앞쪽 발, 뒤쪽 발]
SIDE_FEET = {
    0: [(10, 14, 0), (15, 19, 0)],
    1: [(7, 12, 0), (17, 21, 1)],
    2: [(10, 14, 0), (15, 19, 1)],
    3: [(11, 16, 0), (7, 12, 0)],
    4: [(9, 13, 1), (15, 19, 0)],
}


class Canvas:
    def __init__(self):
        self.im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im, "RGBA")

    def rect(self, x1, y1, x2, y2, c):
        if x2 < x1 or y2 < y1:
            return
        self.d.rectangle([x1, y1, x2, y2], fill=c)

    def ellipse(self, x1, y1, x2, y2, c):
        if x2 < x1 or y2 < y1:
            return
        self.d.ellipse([x1, y1, x2, y2], fill=c)

    def px(self, x, y, c):
        if 0 <= x < W and 0 <= y < H:
            self.im.putpixel((x, y), c)


# ── 머리 ───────────────────────────────────────────────────────
def draw_head_front(cv, pal, bob=0, sway=0):
    b = bob
    # 단발 보브 실루엣
    cv.ellipse(6, 2 + b, 26, 22 + b, pal["hair"])
    cv.ellipse(6, 12 + b, 11, 22 + b, pal["hair"])
    cv.ellipse(21, 12 + b, 26, 22 + b, pal["hair"])
    # 얼굴
    cv.ellipse(9, 8 + b, 23, 22 + b, pal["skin"])
    # 앞머리
    cv.ellipse(8, 2 + b, 24, 13 + b, pal["hair"])
    cv.rect(9, 9 + b, 23, 11 + b, pal["hair"])
    cv.rect(7, 11 + b, 9, 20 + b, pal["hair"])
    cv.rect(23, 11 + b, 25, 20 + b, pal["hair"])
    # 머리카락 하이라이트
    cv.rect(12, 4 + b, 14, 4 + b, pal["hair_hi"])
    cv.rect(17, 3 + b, 20, 3 + b, pal["hair_hi"])
    cv.px(11, 5 + b, pal["hair_hi"])
    # 볼터치
    cv.rect(10, 18 + b, 11, 18 + b, pal["blush"])
    cv.rect(21, 18 + b, 22, 18 + b, pal["blush"])
    # 눈 (2×3 + 흰 반짝임)
    for ex in (12, 19):
        cv.rect(ex, 14 + b, ex + 1, 16 + b, pal["eye"])
        cv.px(ex, 14 + b, pal["eye_hi"])
    # 입
    cv.rect(15, 19 + b, 16, 19 + b, pal["mouth"])
    # 머리끈 리본(오른쪽 머리)
    rx = 24 + sway
    cv.rect(rx, 8 + b, rx + 2, 10 + b, pal["ribbon"])
    cv.px(rx + 1, 9 + b, pal["ribbon_dk"])


def draw_head_back(cv, pal, bob=0, sway=0):
    b = bob
    cv.ellipse(6, 2 + b, 26, 22 + b, pal["hair"])
    cv.ellipse(6, 12 + b, 11, 22 + b, pal["hair"])
    cv.ellipse(21, 12 + b, 26, 22 + b, pal["hair"])
    cv.rect(8, 6 + b, 23, 20 + b, pal["hair"])
    cv.rect(9, 21 + b, 22, 21 + b, pal["hair"])
    cv.rect(12, 4 + b, 19, 4 + b, pal["hair_hi"])
    cv.px(10, 5 + b, pal["hair_hi"])
    cv.px(21, 5 + b, pal["hair_hi"])
    # 머리끈 리본(뒤에서 보면 왼쪽)
    rx = 5 - sway
    cv.rect(rx, 8 + b, rx + 2, 10 + b, pal["ribbon"])
    cv.px(rx + 1, 9 + b, pal["ribbon_dk"])
    # 목덜미
    cv.rect(14, 21 + b, 17, 22 + b, pal["skin_sh"])


def draw_head_side(cv, pal, bob=0, sway=0):
    """왼쪽을 바라보는 옆모습."""
    b = bob
    # 뒷머리(오른쪽이 뒤통수)
    cv.ellipse(9, 2 + b, 25, 22 + b, pal["hair"])
    # 얼굴 옆면(왼쪽으로 얼굴이 보인다)
    cv.ellipse(7, 9 + b, 20, 22 + b, pal["skin"])
    cv.rect(7, 12 + b, 10, 20 + b, pal["skin"])
    # 뒤통수 머리카락(얼굴 뒤쪽을 덮는다)
    cv.rect(18, 5 + b, 24, 19 + b, pal["hair"])
    cv.ellipse(16, 13 + b, 25, 22 + b, pal["hair"])
    # 앞머리
    cv.ellipse(7, 2 + b, 22, 11 + b, pal["hair"])
    cv.rect(7, 9 + b, 11, 10 + b, pal["hair"])
    cv.rect(12, 10 + b, 15, 11 + b, pal["hair"])
    # 하이라이트
    cv.rect(14, 4 + b, 17, 4 + b, pal["hair_hi"])
    # 눈 하나
    cv.rect(11, 14 + b, 12, 16 + b, pal["eye"])
    cv.px(11, 14 + b, pal["eye_hi"])
    # 볼터치 · 입 · 작은 코
    cv.rect(10, 18 + b, 11, 18 + b, pal["blush"])
    cv.rect(9, 19 + b, 10, 19 + b, pal["mouth"])
    cv.px(7, 16 + b, pal["skin_sh"])
    # 리본(뒤통수 쪽)
    rx = 20 + sway
    cv.rect(rx, 8 + b, rx + 2, 10 + b, pal["ribbon"])
    cv.px(rx + 1, 9 + b, pal["ribbon_dk"])


# ── 한복 ───────────────────────────────────────────────────────
def arm_hanbok_front(cv, pal, b, side, swing):
    """side: -1 화면 왼팔, +1 화면 오른팔. swing: -1 앞(짧게), 0, +1 뒤(길게)."""
    x1 = 6 if side < 0 else 22
    dx = side * (1 if swing > 0 else 0)
    x1 += dx
    bot = 29 + b + swing
    cv.rect(x1, 24 + b, x1 + 3, bot, pal["top"])
    cv.rect(x1, bot, x1 + 3, bot, pal["collar"])       # 소매 끝 파란 띠
    cv.rect(x1 + 1, bot + 1, x1 + 2, bot + 1, pal["skin"])  # 손


def draw_torso_hanbok_front(cv, pal, b=0, back=False):
    cv.rect(11, 22 + b, 20, 22 + b, pal["top"])
    cv.rect(10, 23 + b, 21, 30 + b, pal["top"])
    cv.rect(9, 24 + b, 9, 29 + b, pal["top"])
    cv.rect(22, 24 + b, 22, 29 + b, pal["top"])
    cv.rect(10, 30 + b, 21, 30 + b, pal["top_sh"])
    if back:
        cv.rect(13, 22 + b, 18, 23 + b, pal["collar"])
        cv.rect(14, 24 + b, 17, 24 + b, pal["collar_dk"])
    else:
        # 깃(연한 파랑 V) + 고름 나비
        cv.rect(14, 22 + b, 15, 23 + b, pal["collar"])
        cv.rect(16, 22 + b, 17, 23 + b, pal["collar"])
        cv.px(15, 24 + b, pal["collar_dk"])
        cv.px(16, 24 + b, pal["collar_dk"])
        cv.rect(15, 25 + b, 16, 25 + b, pal["collar_dk"])
        cv.rect(14, 27 + b, 17, 28 + b, pal["collar"])
        cv.px(15, 28 + b, pal["collar_dk"])
        cv.rect(15, 29 + b, 16, 30 + b, pal["collar"])


def draw_skirt_front(cv, pal, b=0, sway=0):
    top = 29 + b
    for y in range(top, 42):
        k = (y - top) / float(41 - top)
        half = 5 + k * 5.0
        dx = sway if y > 36 else 0
        x1 = int(round(15.5 - half)) + dx
        x2 = int(round(16.5 + half)) + dx
        cv.rect(x1, y, x2, y, pal["skirt"])
        cv.px(x1, y, pal["skirt_sh"])
        cv.px(x2, y, pal["skirt_sh"])
    for xx in (11, 20):
        cv.rect(xx, top + 4, xx, 40, pal["skirt_sh"])
    cv.rect(7 + sway, 41, 24 + sway, 41, pal["skirt_hi"])
    cv.rect(10, top, 21, top, pal["collar_dk"])


def draw_skirt_side(cv, pal, b=0, sway=0):
    top = 29 + b
    for y in range(top, 42):
        k = (y - top) / float(41 - top)
        half = 3.5 + k * 5.0
        shift = sway if y > 36 else 0
        x1 = int(round(15.0 - half)) + shift
        x2 = int(round(17.0 + half)) + shift
        cv.rect(x1, y, x2, y, pal["skirt"])
        cv.px(x1, y, pal["skirt_sh"])
        cv.px(x2, y, pal["skirt_sh"])
    cv.rect(12, top + 4, 12, 40, pal["skirt_sh"])
    cv.rect(7 + sway, 41, 25 + sway, 41, pal["skirt_hi"])
    cv.rect(11, top, 20, top, pal["collar_dk"])


def draw_shoe(cv, pal, x1, x2, lift):
    bottom = GROUND - lift
    cv.rect(x1, bottom - 3, x2, bottom - 1, pal["shoe"])
    cv.rect(x1, bottom, x2, bottom, pal["shoe_sh"])
    if lift > 0:
        cv.rect(x1, bottom - 3, x2, bottom - 3, pal["shoe_sh"])


def draw_torso_hanbok_side(cv, pal, b=0):
    cv.rect(12, 22 + b, 19, 22 + b, pal["top"])
    cv.rect(11, 23 + b, 20, 30 + b, pal["top"])
    cv.rect(11, 30 + b, 20, 30 + b, pal["top_sh"])
    # 옆에서 보는 깃
    cv.rect(12, 22 + b, 13, 25 + b, pal["collar"])
    cv.rect(13, 26 + b, 14, 27 + b, pal["collar"])


def arm_hanbok_side(cv, pal, b, swing, far=False):
    x1 = 13 + swing * 3
    col = pal["top_sh"] if far else pal["top"]
    cv.rect(x1, 24 + b, x1 + 2, 29 + b, col)
    if not far:
        cv.rect(x1 + 2, 24 + b, x1 + 2, 28 + b, pal["top_sh"])   # 소매 이음선
    cv.rect(x1, 29 + b, x1 + 2, 29 + b, pal["collar_dk"] if far else pal["collar"])
    cv.rect(x1 + 1, 30 + b, x1 + 1, 30 + b, pal["skin_sh"] if far else pal["skin"])


# ── 후드티 ─────────────────────────────────────────────────────
def draw_legs_front_hoodie(cv, pal, feet):
    for (x1, x2, lift) in feet:
        bottom = GROUND - lift
        cv.rect(x1, 35, x2, bottom - 4, pal["pants"])
        cv.rect(x1, bottom - 4, x2, bottom - 4, pal["pants_sh"])
        cv.rect(x1, bottom - 3, x2, bottom - 1, pal["shoe"])
        cv.rect(x1, bottom, x2, bottom, pal["shoe_sh"])


def draw_legs_side_hoodie(cv, pal, feet):
    for i, (x1, x2, lift) in enumerate(feet):
        bottom = GROUND - lift
        pants = pal["pants_sh"] if i == 0 else pal["pants"]
        cv.rect(x1, 35, x2, bottom - 4, pants)
        cv.rect(x1, bottom - 4, x2, bottom - 4, pal["pants_sh"])
        cv.rect(x1, bottom - 3, x2, bottom - 1, pal["shoe"] if i else pal["shoe"])
        cv.rect(x1, bottom, x2, bottom, pal["shoe_sh"])


def draw_torso_hoodie_front(cv, pal, b=0, back=False):
    cv.rect(10, 22 + b, 21, 22 + b, pal["top"])
    cv.rect(9, 23 + b, 22, 34 + b, pal["top"])
    cv.rect(9, 34 + b, 22, 34 + b, pal["top_sh"])
    # 후드(목 뒤)
    cv.rect(11, 21 + b, 20, 22 + b, pal["collar"])
    if back:
        cv.rect(12, 23 + b, 19, 24 + b, pal["collar"])
    else:
        cv.rect(12, 30 + b, 19, 30 + b, pal["top_sh"])
        cv.rect(12, 31 + b, 19, 31 + b, pal["top_sh"])
        # 후드 끈
        cv.rect(14, 24 + b, 14, 26 + b, pal["top_sh"])
        cv.rect(17, 24 + b, 17, 26 + b, pal["top_sh"])


def arm_hoodie_front(cv, pal, b, side, swing):
    x1 = 6 if side < 0 else 22
    dx = side * (1 if swing > 0 else 0)
    x1 += dx
    bot = 31 + b + swing
    cv.rect(x1, 24 + b, x1 + 3, bot, pal["top"])
    cv.rect(x1, bot, x1 + 3, bot, pal["top_sh"])
    cv.rect(x1 + 1, bot + 1, x1 + 2, bot + 1, pal["skin"])


def draw_torso_hoodie_side(cv, pal, b=0):
    cv.rect(11, 22 + b, 20, 22 + b, pal["top"])
    cv.rect(10, 23 + b, 21, 34 + b, pal["top"])
    cv.rect(10, 34 + b, 21, 34 + b, pal["top_sh"])
    cv.rect(11, 21 + b, 19, 22 + b, pal["collar"])


def arm_hoodie_side(cv, pal, b, swing, far=False):
    x1 = 13 + swing * 3
    col = pal["top_sh"] if far else pal["top"]
    cv.rect(x1, 24 + b, x1 + 2, 31 + b, col)
    if not far:
        cv.rect(x1 + 2, 24 + b, x1 + 2, 30 + b, pal["top_sh"])   # 소매 이음선
    cv.rect(x1, 31 + b, x1 + 2, 31 + b, pal["top_sh"])
    cv.rect(x1 + 1, 32 + b, x1 + 1, 32 + b, pal["skin_sh"] if far else pal["skin"])


# ── 한 프레임 그리기 ───────────────────────────────────────────
def draw_frame(style, pal, row, col):
    f = FRAMES[col]
    b = f["bob"]
    cv = Canvas()
    if style == "hanbok":
        if row in (0, 1):
            back = row == 1
            draw_torso_hanbok_front(cv, pal, 0, back=back)
            draw_skirt_front(cv, pal, 0, sway=f["sway"])
            for (x1, x2, lift) in f["feet"]:
                draw_shoe(cv, pal, x1, x2, lift)
            arm_hanbok_front(cv, pal, 0, -1, f["armL"])
            arm_hanbok_front(cv, pal, 0, +1, f["armR"])
            if back:
                draw_head_back(cv, pal, b, f["sway"])
            else:
                draw_head_front(cv, pal, b, f["sway"])
        else:  # 옆모습 (왼쪽을 봄)
            sf = SIDE_FEET[col]
            arm_hanbok_side(cv, pal, 0, -f["armR"], far=True)
            draw_torso_hanbok_side(cv, pal, 0)
            draw_skirt_side(cv, pal, 0, sway=f["sway"])
            # 뒤쪽 발 먼저, 앞쪽 발 나중
            draw_shoe(cv, pal, sf[1][0], sf[1][1], sf[1][2])
            draw_shoe(cv, pal, sf[0][0], sf[0][1], sf[0][2])
            arm_hanbok_side(cv, pal, 0, f["armL"], far=False)
            draw_head_side(cv, pal, b, f["sway"])
    else:  # hoodie
        if row in (0, 1):
            back = row == 1
            draw_legs_front_hoodie(cv, pal, f["feet"])
            draw_torso_hoodie_front(cv, pal, 0, back=back)
            arm_hoodie_front(cv, pal, 0, -1, f["armL"])
            arm_hoodie_front(cv, pal, 0, +1, f["armR"])
            if back:
                draw_head_back(cv, pal, b, f["sway"])
            else:
                draw_head_front(cv, pal, b, f["sway"])
        else:
            sf = SIDE_FEET[col]
            arm_hoodie_side(cv, pal, 0, -f["armR"], far=True)
            draw_legs_side_hoodie(cv, pal, [sf[1], sf[0]])
            draw_torso_hoodie_side(cv, pal, 0)
            arm_hoodie_side(cv, pal, 0, f["armL"], far=False)
            draw_head_side(cv, pal, b, f["sway"])

    if row == 3:
        cv.im = cv.im.transpose(Image.FLIP_LEFT_RIGHT)
    return cv.im


def build_sheet(style, pal):
    sheet = Image.new("RGBA", (W * COLS, H * ROWS), (0, 0, 0, 0))
    for row in range(ROWS):
        for col in range(COLS):
            sheet.alpha_composite(draw_frame(style, pal, row, col), (col * W, row * H))
    return sheet.resize((W * COLS * SCALE, H * ROWS * SCALE), Image.NEAREST)


def build_occluders():
    """🎭 마을 앞·뒤 가림용 소품 PNG — town-map.png 에서 그대로 떠내고 실루엣만 남긴다.

    town-map.png 위에 같은 그림을 한 겹 더 얹고 z-index 를 y 로 정렬하므로,
    캐릭터가 소품 뒤(y가 작음)로 가면 소품이 캐릭터를 자연스럽게 가린다.
    """
    src = Image.open(os.path.join(OUT_DIR, "town-map.png")).convert("RGBA")
    Wm, Hm = src.size
    jobs = [
        # id, box(left, top, w, h: 지도 %), shapes — ('e', cx, cy, rx, ry) / ('r', x1, y1, x2, y2) 모두 지도 %
        ("town-fg-fountain.png", (40, 41, 22, 14), [
            ("e", 51.0, 50.2, 9.7, 4.0),   # 물동이(둥근 받침)
            ("e", 51.0, 46.3, 4.5, 2.5),   # 위 물그릇
            ("r", 47.6, 42.2, 54.6, 46.6), # 솟아오르는 물줄기
        ]),
        ("town-fg-tree.png", (68, 78, 22, 14), [
            ("e", 78.3, 83.8, 8.0, 4.0),   # 벚꽃 나무 잎(둥근 꽃무리)
            ("r", 77.3, 86.0, 82.2, 91.4), # 줄기
        ]),
    ]
    for name, (bx, by, bw, bh), shapes in jobs:
        x0, y0 = int(round(Wm * bx / 100)), int(round(Hm * by / 100))
        x1, y1 = int(round(Wm * (bx + bw) / 100)), int(round(Hm * (by + bh) / 100))
        crop = src.crop((x0, y0, x1, y1)).convert("RGBA")
        cw, ch = crop.size
        mask = Image.new("L", (cw, ch), 0)
        md = ImageDraw.Draw(mask)
        for sh in shapes:
            if sh[0] == "e":
                _, cx, cy, rx, ry = sh
                ex0 = (cx - rx - bx) / bw * cw
                ex1 = (cx + rx - bx) / bw * cw
                ey0 = (cy - ry - by) / bh * ch
                ey1 = (cy + ry - by) / bh * ch
                md.ellipse([ex0, ey0, ex1, ey1], fill=255)
            else:
                _, ax1, ay1, ax2, ay2 = sh
                md.rectangle([(ax1 - bx) / bw * cw, (ay1 - by) / bh * ch, (ax2 - bx) / bw * cw, (ay2 - by) / bh * ch], fill=255)
        # 가장자리 1px 부풀리기(계단 진 테두리 방지)
        from PIL import ImageFilter
        mask = mask.filter(ImageFilter.MaxFilter(3))
        crop.putalpha(mask)
        out = os.path.join(OUT_DIR, name)
        crop.save(out, optimize=True)
        print("saved", out, crop.size, os.path.getsize(out), "bytes")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for style, pal, name in (("hanbok", HANBOK, "sprite-hanbok.png"), ("hoodie", HOODIE, "sprite-hoodie.png")):
        big = build_sheet(style, pal)
        out = os.path.join(OUT_DIR, name)
        big.save(out, optimize=True)
        print("saved", out, big.size, os.path.getsize(out), "bytes")
    build_occluders()


if __name__ == "__main__":
    main()
