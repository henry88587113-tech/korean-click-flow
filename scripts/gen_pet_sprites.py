#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""🐶 따라다니는 강아지 스프라이트 시트 생성기 (v1.3.0 · ₩0 · 순수 코드 드로잉)

public/miniroom/sprite-pet-maltese.png · sprite-pet-chihuahua.png 를 만든다.
- 사람 미니미(sprite-hanbok/sprite-hoodie.png)와 완전히 같은 규격:
  시트 5열(0=idle, 1~4=걷기 4프레임) × 4행(0=앞, 1=뒤, 2=왼쪽, 3=오른쪽) · 논리 픽셀 32×46 · 4배 확대(640×736)
- 발끝(최하단 줄 y=45)은 모든 프레임에서 같은 지면선에 고정 — 발만 교대로 들썩이며 쫄랑쫄랑 걷는다.
- A안 파스텔 픽셀 화풍 그대로 — 말티즈(하양 복슬복슬 · 분홍 리본 · 빨간 볼) / 치와와(갈색·크림 · 큰 귀 · 똘망한 눈)
- 외부 이미지 생성·유료 API 0. 이 스크립트 하나로 같은 결과를 언제든 다시 만들 수 있다.
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "public", "miniroom")
W, H = 32, 46
COLS, ROWS = 5, 4
SCALE = 4
GROUND = H - 1  # 지면선(발끝이 닿는 마지막 줄)

MALTESE = dict(
    fur=(255, 252, 245, 255), fur_sh=(214, 199, 178, 255), fur_hi=(255, 255, 255, 255),
    ear=(238, 227, 210, 255),
    ribbon=(247, 168, 190, 255), ribbon_dk=(222, 124, 152, 255),
    blush=(246, 146, 138, 235),
    eye=(59, 42, 32, 255), eye_hi=(255, 255, 255, 255),
    nose=(86, 64, 58, 255), mouth=(201, 107, 107, 255), tongue=(245, 140, 152, 255),
)

CHIHUAHUA = dict(
    fur=(226, 181, 129, 255), fur_sh=(191, 142, 94, 255), fur_hi=(250, 232, 204, 255),
    ear=(214, 164, 112, 255), ear_in=(247, 193, 176, 255),
    ribbon=(143, 199, 232, 255), ribbon_dk=(112, 160, 196, 255),
    blush=(247, 168, 150, 235),
    eye=(52, 36, 28, 255), eye_hi=(255, 255, 255, 255),
    nose=(64, 46, 40, 255), mouth=(178, 92, 92, 255), tongue=(245, 140, 152, 255),
    collar=(143, 201, 180, 255), collar_dk=(108, 168, 148, 255),
)

# 걷기 프레임별 값 — bob: 몸통 위아래(-1 = 살짝 들썩), liftL/R: 앞발 들림, liftBL/BR: 뒷발, wag: 꼬리 흔들림(-1/0/+1)
FRAMES = {
    0: dict(bob=0, liftL=0, liftR=0, liftBL=0, liftBR=0, wag=0),
    1: dict(bob=0, liftL=2, liftR=0, liftBL=0, liftBR=1, wag=1),
    2: dict(bob=-1, liftL=0, liftR=0, liftBL=0, liftBR=0, wag=0),
    3: dict(bob=0, liftL=0, liftR=2, liftBL=1, liftBR=0, wag=-1),
    4: dict(bob=-1, liftL=1, liftR=0, liftBL=0, liftBR=0, wag=0),
}


class Canvas:
    def __init__(self):
        self.im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im, "RGBA")

    def rect(self, x1, y1, x2, y2, c):
        if x2 < x1 or y2 < y1:
            return
        x1 = max(0, min(W - 1, x1)); x2 = max(0, min(W - 1, x2))
        y1 = max(0, min(H - 1, y1)); y2 = max(0, min(H - 1, y2))
        self.d.rectangle([x1, y1, x2, y2], fill=c)

    def ellipse(self, x1, y1, x2, y2, c):
        if x2 < x1 or y2 < y1:
            return
        self.d.ellipse([x1, y1, x2, y2], fill=c)

    def px(self, x, y, c):
        if 0 <= x < W and 0 <= y < H:
            self.im.putpixel((x, y), c)


# ── 발 ─────────────────────────────────────────────────────────
def paw(cv, pal, x1, x2, lift, far=False):
    """앞에서 본 발 — 지면(45)에서 lift 만큼 들린다."""
    bottom = GROUND - lift
    col = pal["fur_sh"] if far else pal["fur"]
    cv.rect(x1, bottom - 2, x2, bottom - 1, col)
    cv.rect(x1, bottom, x2, bottom, pal["fur_sh"])
    if lift > 0:
        cv.rect(x1, bottom - 2, x2, bottom - 2, pal["fur_sh"])


def side_leg(cv, pal, x1, x2, lift, far=False):
    bottom = GROUND - lift
    col = pal["fur_sh"] if far else pal["fur"]
    cv.rect(x1, bottom - 4, x2, bottom - 1, col)
    cv.rect(x1, bottom, x2, bottom, pal["fur_sh"])


# ── 말티즈 ─────────────────────────────────────────────────────
def maltese_front(cv, pal, f, back=False):
    b = f["bob"]
    # 꼬리(몸 뒤 오른쪽으로 살짝 보임)
    cv.ellipse(22, 33 + b + f["wag"], 28, 39 + b + f["wag"], pal["fur_sh"])
    cv.ellipse(23, 32 + b + f["wag"], 27, 37 + b + f["wag"], pal["fur"])
    # 다리(몸통 아래로 짧게) — 걷기 프레임에서 한쪽 발이 들린다
    for (lx1, lx2, lift) in ((11, 14, f["liftL"]), (18, 21, f["liftR"])):
        cv.rect(lx1, 36, lx2, GROUND - lift - 2, pal["fur_sh"])
        cv.rect(lx1 + 1, 36, lx2 - 1, GROUND - lift - 2, pal["fur"])
    # 몸통(복슬복슬) — 살짝 진한 테두리로 밝은 배경에서도 또렷하게
    cv.ellipse(8, 31 + b, 24, 42, pal["fur_sh"])
    cv.ellipse(9, 32 + b, 23, 41, pal["fur"])
    cv.ellipse(10, 37, 22, 41, pal["fur_sh"])
    cv.ellipse(10, 33 + b, 22, 40, pal["fur"])
    # 발
    paw(cv, pal, 10, 14, f["liftL"])
    paw(cv, pal, 18, 22, f["liftR"])
    # 머리(구름처럼 복슬) — 테두리
    cv.ellipse(3, 21 + b, 29, 38 + b, pal["fur_sh"])
    cv.ellipse(4, 22 + b, 28, 37 + b, pal["fur"])
    cv.ellipse(8, 19 + b, 15, 26 + b, pal["fur"])
    cv.ellipse(14, 18 + b, 20, 25 + b, pal["fur"])
    cv.ellipse(19, 20 + b, 25, 27 + b, pal["fur"])
    # 귀(양옆 복슬)
    cv.ellipse(2, 26 + b, 9, 37 + b, pal["ear"])
    cv.ellipse(23, 26 + b, 30, 37 + b, pal["ear"])
    if back:
        # 뒤통수 — 얼굴 없음, 리본은 왼쪽 위
        cv.ellipse(11, 25 + b, 21, 34 + b, pal["fur_hi"])
        cv.rect(5, 22 + b, 8, 24 + b, pal["ribbon"])
        cv.rect(4, 25 + b, 7, 26 + b, pal["ribbon_dk"])
        cv.rect(8, 20 + b, 10, 21 + b, pal["ribbon_dk"])
        cv.rect(9, 21 + b, 12, 24 + b, pal["ribbon"])
        cv.px(10, 22 + b, pal["ribbon_dk"])
    else:
        # 얼굴(밝은 흰색)
        cv.ellipse(9, 26 + b, 23, 36 + b, pal["fur_hi"])
        # 똘망 눈
        for ex in (11, 19):
            cv.rect(ex, 29 + b, ex + 1, 31 + b, pal["eye"])
            cv.px(ex, 29 + b, pal["eye_hi"])
        # 코 · 입 · 볼터치(빨간 볼)
        cv.rect(15, 32 + b, 16, 32 + b, pal["nose"])
        cv.px(14, 34 + b, pal["mouth"])
        cv.px(17, 34 + b, pal["mouth"])
        cv.rect(15, 34 + b, 16, 34 + b, pal["tongue"])
        cv.rect(8, 33 + b, 9, 33 + b, pal["blush"])
        cv.rect(22, 33 + b, 23, 33 + b, pal["blush"])
        # 분홍 리본(오른쪽 머리 위)
        cv.rect(19, 20 + b, 21, 22 + b, pal["ribbon"])
        cv.rect(23, 20 + b, 25, 22 + b, pal["ribbon"])
        cv.rect(22, 21 + b, 22, 21 + b, pal["ribbon_dk"])
        cv.px(20, 21 + b, pal["ribbon_dk"])
        cv.px(24, 21 + b, pal["ribbon_dk"])


def maltese_side(cv, pal, f):
    b = f["bob"]
    # 꼬리(뒤통수 쪽 — 오른쪽)
    cv.ellipse(25, 30 + b + f["wag"], 31, 36 + b + f["wag"], pal["fur"])
    cv.ellipse(26, 31 + b + f["wag"], 31, 35 + b + f["wag"], pal["fur_hi"])
    # 몸통 — 테두리
    cv.ellipse(9, 30 + b, 28, 44, pal["fur_sh"])
    cv.ellipse(10, 31 + b, 27, 43, pal["fur"])
    cv.ellipse(11, 37, 26, 43, pal["fur_sh"])
    cv.ellipse(11, 32 + b, 26, 42, pal["fur"])
    # 먼 쪽 다리
    side_leg(cv, pal, 14, 17, f["liftBR"], far=True)
    side_leg(cv, pal, 24, 27, f["liftR"], far=True)
    # 가까운 쪽 다리
    side_leg(cv, pal, 11, 14, f["liftL"])
    side_leg(cv, pal, 21, 24, f["liftBL"])
    # 머리(왼쪽을 바라봄) — 테두리
    cv.ellipse(1, 21 + b, 20, 38 + b, pal["fur_sh"])
    cv.ellipse(2, 22 + b, 19, 37 + b, pal["fur"])
    cv.ellipse(4, 19 + b, 11, 25 + b, pal["fur"])
    cv.ellipse(8, 18 + b, 14, 24 + b, pal["fur"])
    cv.ellipse(12, 20 + b, 17, 26 + b, pal["fur"])
    # 귀(뒤쪽 복슬)
    cv.ellipse(12, 25 + b, 19, 37 + b, pal["ear"])
    # 얼굴
    cv.ellipse(3, 27 + b, 14, 36 + b, pal["fur_hi"])
    cv.rect(7, 29 + b, 8, 31 + b, pal["eye"])
    cv.px(7, 29 + b, pal["eye_hi"])
    cv.rect(2, 32 + b, 3, 32 + b, pal["nose"])
    cv.px(4, 34 + b, pal["mouth"])
    cv.px(5, 34 + b, pal["tongue"])
    cv.rect(7, 33 + b, 8, 33 + b, pal["blush"])
    # 분홍 리본(머리 위)
    cv.rect(8, 20 + b, 10, 22 + b, pal["ribbon"])
    cv.rect(12, 20 + b, 14, 22 + b, pal["ribbon"])
    cv.px(11, 21 + b, pal["ribbon_dk"])


# ── 치와와 ─────────────────────────────────────────────────────
def chihuahua_front(cv, pal, f, back=False):
    b = f["bob"]
    # 꼬리
    cv.ellipse(22, 32 + b + f["wag"], 27, 38 + b + f["wag"], pal["fur_sh"])
    cv.ellipse(23, 32 + b + f["wag"], 26, 36 + b + f["wag"], pal["fur"])
    # 몸통(가슴 크림색)
    cv.ellipse(10, 33 + b, 22, 44, pal["fur"])
    cv.ellipse(12, 35 + b, 20, 43, pal["fur_hi"])
    # 다리 ± 발
    paw(cv, pal, 10, 14, f["liftL"])
    paw(cv, pal, 18, 22, f["liftR"])
    # 큰 귀 2개 (머리 뒤)
    cv.ellipse(2, 17 + b, 10, 31 + b, pal["ear"])
    cv.ellipse(22, 17 + b, 30, 31 + b, pal["ear"])
    cv.ellipse(4, 20 + b, 8, 30 + b, pal["ear_in"])
    cv.ellipse(24, 20 + b, 28, 30 + b, pal["ear_in"])
    # 머리
    cv.ellipse(7, 22 + b, 25, 36 + b, pal["fur"])
    if back:
        cv.ellipse(12, 25 + b, 20, 32 + b, pal["fur_sh"])
        # 목걸이(뒤)
        cv.rect(11, 34 + b, 21, 35 + b, pal["collar_dk"])
    else:
        # 얼굴(크림색 주둥이)
        cv.ellipse(10, 27 + b, 22, 36 + b, pal["fur_hi"])
        # 똘망 눈 (2×3)
        for ex in (11, 19):
            cv.rect(ex, 28 + b, ex + 1, 30 + b, pal["eye"])
            cv.px(ex, 28 + b, pal["eye_hi"])
        # 코 · 입
        cv.rect(15, 32 + b, 16, 32 + b, pal["nose"])
        cv.px(14, 34 + b, pal["mouth"])
        cv.px(17, 34 + b, pal["mouth"])
        cv.rect(15, 34 + b, 16, 34 + b, pal["tongue"])
        cv.rect(8, 33 + b, 9, 33 + b, pal["blush"])
        cv.rect(22, 33 + b, 23, 33 + b, pal["blush"])
        # 목걸이(청록)
        cv.rect(11, 36 + b, 21, 37 + b, pal["collar"])
        cv.rect(15, 37 + b, 17, 37 + b, pal["collar_dk"])


def chihuahua_side(cv, pal, f):
    b = f["bob"]
    # 꼬리
    cv.ellipse(25, 30 + b + f["wag"], 31, 36 + b + f["wag"], pal["fur"])
    cv.ellipse(26, 31 + b + f["wag"], 30, 35 + b + f["wag"], pal["fur_hi"])
    # 몸통
    cv.ellipse(11, 32 + b, 27, 43, pal["fur"])
    cv.ellipse(13, 36 + b, 25, 43, pal["fur_hi"])
    # 먼 쪽 다리
    side_leg(cv, pal, 15, 18, f["liftBR"], far=True)
    side_leg(cv, pal, 24, 27, f["liftR"], far=True)
    # 가까운 쪽 다리
    side_leg(cv, pal, 12, 15, f["liftL"])
    side_leg(cv, pal, 21, 24, f["liftBL"])
    # 큰 귀 (옆모습 — 위로 쫑긋)
    cv.ellipse(9, 15 + b, 17, 30 + b, pal["ear"])
    cv.ellipse(11, 18 + b, 15, 29 + b, pal["ear_in"])
    # 머리
    cv.ellipse(2, 22 + b, 19, 36 + b, pal["fur"])
    cv.ellipse(3, 27 + b, 14, 36 + b, pal["fur_hi"])
    # 눈 · 코 · 입
    cv.rect(7, 28 + b, 8, 30 + b, pal["eye"])
    cv.px(7, 28 + b, pal["eye_hi"])
    cv.rect(2, 32 + b, 3, 32 + b, pal["nose"])
    cv.px(4, 34 + b, pal["mouth"])
    cv.px(5, 34 + b, pal["tongue"])
    cv.rect(8, 33 + b, 9, 33 + b, pal["blush"])
    # 목걸이
    cv.rect(14, 34 + b, 18, 35 + b, pal["collar"])
    cv.rect(15, 36 + b, 16, 36 + b, pal["collar_dk"])


def draw_frame(kind, pal, row, col):
    f = FRAMES[col]
    cv = Canvas()
    if kind == "maltese":
        if row in (0, 1):
            maltese_front(cv, pal, f, back=(row == 1))
        else:
            maltese_side(cv, pal, f)
    else:
        if row in (0, 1):
            chihuahua_front(cv, pal, f, back=(row == 1))
        else:
            chihuahua_side(cv, pal, f)
    if row == 3:
        cv.im = cv.im.transpose(Image.FLIP_LEFT_RIGHT)
    return cv.im


def build_sheet(kind, pal):
    sheet = Image.new("RGBA", (W * COLS, H * ROWS), (0, 0, 0, 0))
    for row in range(ROWS):
        for col in range(COLS):
            sheet.alpha_composite(draw_frame(kind, pal, row, col), (col * W, row * H))
    return sheet.resize((W * COLS * SCALE, H * ROWS * SCALE), Image.NEAREST)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for kind, pal, name in (
        ("maltese", MALTESE, "sprite-pet-maltese.png"),
        ("chihuahua", CHIHUAHUA, "sprite-pet-chihuahua.png"),
    ):
        big = build_sheet(kind, pal)
        out = os.path.join(OUT_DIR, name)
        big.save(out, optimize=True)
        print("saved", out, big.size, os.path.getsize(out), "bytes")


if __name__ == "__main__":
    main()
