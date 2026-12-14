#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""듣고 따라 말하기 교재 PDF → 페이지별 (제목, 문장, 영어 뜻) 추출기.

`migrate_old_listen_books.py`(구버전 이식)와 `repair_listen_repeat_steps.py`(전수 정비)가
같은 규칙을 쓰도록 여기에 모아 둔다.

추출 규칙
1. 줄은 페이지 위→아래 위치(y) 순으로 읽는다. PDF 텍스트 스트림 순서는 디자인에 따라
   뒤섞여 있어서(예: 초급 2권 '~부터 ~까지' 3번 문장이 맨 끝에 나옴) 위치로 정렬한다.
2. 머리글·소제목·안내 문구는 문장으로 쓰지 않는다.
   (예: `패턴 13`, `현재·과거·긍정·부정·질문 즉시 말하기`, `짧은 문장 3개를 말해 보세요.`,
    `질문 듣기 → 긍정·부정으로 대답하기`, `긍정문 · 부정문 · 의문문 반복 연습`,
    `쉬운 문장부터 차근차근! ~부터 ~까지 패턴을 소리 내어 연습해요.`, `01 — Go / 가요` …)
   같은 줄이 페이지 안에서 2번 이상 겹쳐 그려진 줄은 머리글로 본다(예: `~해요?` ×3).
3. 한 줄에 다 들어가지 않아 잘린 줄은 이어 붙인다.
   (예: `저는 평일에 오전 아홉 시부터 오후` + `여섯 시까지 회사에 있어요.`,
    `친구들은 물을 마셔요? 아니요, 물을 안 마셔` + `요.` — 영어 줄이 사이에 끼는 경우도 있다.)
4. 한국어 문장 바로 뒤(안내 문구 1~2줄은 건너뛰고)에 오는 영어 줄을 그 문장의 뜻으로 짝짓는다.
   한국어 문장과 영어 뜻이 한 줄이라도 밀리지 않게 하기 위한 규칙이다.
5. 문장부호로 끝나지 않는 짧은 한국어 줄은 소제목으로 보고 문장에서 뺀다.
6. 페이지 머리글 자체가 그 페이지의 첫 문장인 경우(예: 4권 `여기 있었어요?` + `Were you here?`)
   머리글의 한국어 줄에 그 영어 줄을 짝지어 첫 문장으로 넣는다.
"""
import re

import pymupdf

HANGUL = re.compile(r"[가-힣]")
LATIN = re.compile(r"[A-Za-z]")
SENT_END = re.compile(r"[.?!…][\"'”’)\]]?$")

# 머리글·소제목·안내 문구(문장이 아닌 줄). 여기에 걸리면 문장/뜻 어디에도 쓰지 않는다.
NOISE_RE = re.compile(
    r"(말문클릭|MALMOON|KoreanClick|Baewumnuri|KOREAN\s*BASICS|^Alphabet$|"
    r"현재·과거|긍정·부정|긍정문\s*·\s*부정문|질문\s*듣기|"
    r"짧은\s*문장\s*\d+개|말해\s*보세요|말하기\s*미션|소리\s*내어|따라\s*말|문장을\s*듣고|"
    r"반대말을\s*바꿔|차근차근|"
    r"패턴\s*미등록|디자인\s*테스트|통합교재|"
    r"^패턴\s*\d+|^STEP\s*\d+|^Unit\b|^PAGE\b|^Page\b|^p\.\s*\d+|"
    r"^\d{1,3}\s*쪽$|^[0-9]{1,3}$|^C\s*O\s*N\s*T\s*E\s*N\s*T\s*S$|"
    r"^\d{1,2}\s*[—–-]\s*\S)",
    re.I,
)
# `01 — Go / 가요` 처럼 번호가 붙은 머리글 (제목으로 쓸 때는 번호를 떼고 쓴다)
NUMBERED_HEADER_RE = re.compile(r"^\d{1,2}\s*[—–-]\s*(.+)$")
BARE_NUMBER_RE = re.compile(r"^[\d\s.]+$")


def clean(text):
    return re.sub(r"\s+", " ", str(text or "")).strip()


def is_noise(text):
    return bool(NOISE_RE.search(text))


def is_english(text):
    if not text or HANGUL.search(text) or not LATIN.search(text):
        return False
    return len(text.split()) >= 2


def is_korean_sentence(text):
    if not text or not HANGUL.search(text):
        return False
    if not (2 <= len(text) <= 90):
        return False
    if is_noise(text):
        return False
    return bool(SENT_END.search(text))


def page_rows(page):
    """페이지 줄을 위→아래 순으로. 같은 글자가 같은 자리에 겹쳐 그려진 복사본은 하나로 줄인다.

    Returns: (rows, repeated_texts)
      rows: [{'text': str, 'y': float, 'x': float}] — 위치 중복 제거 후
      repeated_texts: 원본에서 2회 이상 겹쳐 그려진 줄의 텍스트 집합(= 머리글 후보)
    """
    raw = []
    for block in page.get_text("dict").get("blocks", []):
        if block.get("type") != 0:
            continue
        for line in block.get("lines", []):
            text = clean("".join(span.get("text", "") for span in line.get("spans", [])))
            if not text:
                continue
            raw.append((round(line["bbox"][1], 1), round(line["bbox"][0], 1), text))
    raw.sort()
    counts = {}
    for _, _, text in raw:
        counts[text] = counts.get(text, 0) + 1
    repeated = {text for text, n in counts.items() if n >= 2}
    rows = []
    seen = set()
    for y, x, text in raw:
        key = (text, y)
        if key in seen:
            continue
        seen.add(key)
        rows.append({"text": text, "y": y, "x": x})
    return rows, repeated


def _joins(prev, nxt):
    """prev 줄 끝에 nxt 줄이 이어지는 잘림인지."""
    if is_noise(prev) or is_noise(nxt):
        return False
    if is_english(prev) or HANGUL.search(prev) is None:
        return False
    if SENT_END.search(prev):
        return False
    if len(prev) < 8:
        return False
    if is_english(nxt) or len(nxt) > 20:
        return False
    return True


def join_wrapped(lines):
    """디자인 때문에 잘린 줄을 이어 붙인다."""
    out = []
    for text in lines:
        joined = False
        if out and _joins(out[-1], text):
            prev = out[-1]
            out[-1] = prev.rstrip() + ("" if len(text) <= 4 else " ") + text
            joined = True
        if not joined and len(out) >= 2 and _is_fragment(text):
            # 한국어 줄이 둘로 잘려 그 사이에 영어 뜻 줄이 끼어든 경우 (예: '…안 마셔' / 'Do …' / '요.')
            if is_english(out[-1]) and _joins(out[-2], text):
                out[-2] = out[-2].rstrip() + text
                joined = True
        if not joined:
            out.append(text)
    return out


def _is_fragment(text):
    return bool(text) and HANGUL.search(text) is not None and len(text) <= 4 and not is_english(text)


def split_header(rows, repeated, page_height=842.0):
    """앞머리 머리글 줄과 본문 줄을 나눈다.

    이 교재들은 머리글(패턴/단원 제목·번호)이 페이지 위쪽 띠에만 놓인다.
    위쪽 띠(페이지 높이의 17% 이내)에 있는 줄과, 페이지 안에서 겹쳐 그려진 줄은 머리글로 본다.
    """
    cut = page_height * 0.17
    head = []
    i = 0
    while i < len(rows) and len(head) < 6:
        text = rows[i]["text"]
        if text in repeated or rows[i]["y"] <= cut:
            head.append(text)
            i += 1
            continue
        if is_korean_sentence(text) or is_english(text):
            break
        head.append(text)
        i += 1
    return head, [r["text"] for r in rows[i:]]


def title_from_header(head):
    """머리글 줄에서 단계 제목을 고른다. 번호·안내문은 버리고 마지막 한국어 줄을 쓴다."""
    cands = []
    for text in head:
        if BARE_NUMBER_RE.match(text):
            continue
        m = NUMBERED_HEADER_RE.match(text)
        if m:
            text = clean(m.group(1))
        if is_noise(text) or not text:
            continue
        cands.append(text)
    korean = [c for c in cands if HANGUL.search(c)]
    pool = korean or cands
    if not pool:
        return ""
    title = pool[-1].strip(" /")
    # `~을/를` + `먹어요`, `~이에요/` + `예요` 처럼 두 줄로 나뉜 패턴 제목을 합친다.
    for prev in reversed(pool[-3:-1]):
        if prev.startswith("~") or prev.endswith(("~", "/")):
            merged = (prev + title) if prev.endswith("/") else f"{prev.rstrip(' /')} {title}"
            if len(merged) <= 30:
                title = merged
            break
    return title


def parse_page(page):
    """한 페이지 → {'title': str, 'pairs': [(한국어, 영어), ...]} (문장이 없으면 None)."""
    rows, repeated = page_rows(page)
    head, body = split_header(rows, repeated, page.rect.height)
    title = title_from_header(head)
    body = join_wrapped(body)

    # 머리글 자체가 첫 문장인 페이지: 머리글 다음에 바로 영어 줄이 오는 경우
    pairs = []
    first_idx = next((i for i, t in enumerate(body) if is_korean_sentence(t)), None)
    if first_idx is not None:
        for j in range(0, first_idx + 1):
            cand = body[j]
            if is_noise(cand) or is_korean_sentence(cand):
                continue
            if is_english(cand) and SENT_END.search(title or "") and HANGUL.search(title or ""):
                pairs.append((title, cand))
                break

    for i, text in enumerate(body):
        if not is_korean_sentence(text):
            continue
        translation = ""
        for j in range(i + 1, min(i + 5, len(body))):
            cand = body[j]
            if is_noise(cand):
                continue
            if is_korean_sentence(cand):
                break
            if is_english(cand):
                translation = cand
                break
        pairs.append((text, translation))
    if not pairs:
        return None
    return {"title": title, "pairs": pairs}


def parse_pdf(pdf_path):
    """PDF 전체 → (페이지 수, [{step_no, title, pairs}, ...]) 표지/뒤표지 제외."""
    doc = pymupdf.open(pdf_path)
    pages = []
    last_learning = max(1, doc.page_count - 1)
    for idx in range(1, last_learning):
        parsed = parse_page(doc[idx])
        if not parsed:
            continue
        pages.append({"step_no": idx, "title": parsed["title"], "pairs": parsed["pairs"]})
    return doc.page_count, pages
