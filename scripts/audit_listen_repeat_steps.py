#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""듣고 따라 말하기 단계 전수 검사 — 소제목 노이즈·한/영 밀림·개수 불일치 0건 확인용.

검사 항목
1) 문장 수와 영어 뜻 배열 길이가 같은지
2) 소제목·안내 문구가 문장으로 들어가 있지 않은지 (원본 PDF 추출 규칙과 같은 필터 사용)
3) 한국어 문장 수만큼 영어 뜻이 채워졌는지 — 한 줄이라도 밀렸는지
   (영어가 아예 없는 교재: 알파벳·듣기교재 1 은 한국어만 있는 것이 정상)
4) 문장부호 없이 끝나는 소제목 같은 줄이 섞여 있지 않은지
5) 한 단계 안에 같은 문장이 두 번 들어가지 않았는지
6) `1. 문장` 처럼 번호가 문장에 붙어 있지 않은지
7) 교재별 단계 수가 원본 PDF 학습 페이지 수와 같은지

사용:
  python3 scripts/audit_listen_repeat_steps.py           # 검사만
  python3 scripts/audit_listen_repeat_steps.py --json    # 결과를 JSON 으로
종료 코드: 문제가 있으면 1.
"""
import argparse
import json
import os
import re
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import listen_repeat_extract as extract  # noqa: E402

PROJECT = 'korean-click-flow'
API_KEY = 'AIzaSyClwPnSFcLPbn3-urvwyhShoa_hBb-QlRQ'
ADMIN_EMAIL = os.environ.get('MALMUNCLICK_ADMIN_EMAIL', '')
ADMIN_PASSWORD = os.environ.get('MALMUNCLICK_ADMIN_PASSWORD', '')
DB = f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents'
UA = {'User-Agent': 'Mozilla/5.0'}
SRC = '/workspace/tool-results/old-listen-books.json'
PDF_DIR = '/workspace/tool-results/old-books-pdf'
# 영어 뜻이 원본 PDF에 없는 교재(한국어만 있는 교재) — 한국어 줄만 있는 것이 정상
KOREAN_ONLY_BOOKS = {
    '6adc62c7a73a5cf8fee5f761',  # 한국어 기초 알파벳 1권 (음절 목록)
    '6ad5e5d9b7793e416ba59c3c',  # 말문클릭 듣기교재 1 (구버전 백업 단계)
    '6add78a1f89772c8e0a1e635',  # 한국어 초급 1권 — PDF에 영어 뜻이 없음
    '6adda3675437ea6ea71d1c1b',  # 한국어 초급 2권 — PDF에 영어 뜻이 없음
}
KOREAN_ONLY_LABEL = {
    '6adc62c7a73a5cf8fee5f761': '음절 목록(영어 뜻 없음)',
    '6ad5e5d9b7793e416ba59c3c': '구버전 백업 단계(영어 뜻 없음)',
    '6add78a1f89772c8e0a1e635': '원본 PDF에 영어 뜻 없음',
    '6adda3675437ea6ea71d1c1b': '원본 PDF에 영어 뜻 없음',
}

TITLE_LIKE = re.compile(r'^[^.!?]{2,25}$')


def http_json(url, data=None, method='GET', token=None):
    headers = dict(UA)
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        headers['Content-Type'] = 'application/json'
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=90) as r:
        raw = r.read()
    return json.loads(raw) if raw else {}


def sign_in():
    return http_json(
        f'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={API_KEY}',
        {'email': ADMIN_EMAIL, 'password': ADMIN_PASSWORD, 'returnSecureToken': True},
        method='POST',
    )['idToken']


def from_fs(v):
    if 'stringValue' in v:
        return v['stringValue']
    if 'integerValue' in v:
        return int(v['integerValue'])
    if 'doubleValue' in v:
        return float(v['doubleValue'])
    if 'booleanValue' in v:
        return v['booleanValue']
    if 'nullValue' in v:
        return None
    if 'arrayValue' in v:
        return [from_fs(x) for x in v['arrayValue'].get('values', [])]
    if 'mapValue' in v:
        return {k: from_fs(x) for k, x in v['mapValue'].get('fields', {}).items()}
    return v


def fetch(col, token):
    out = []
    page = None
    while True:
        url = f'{DB}/{col}?pageSize=300'
        if page:
            url += f'&pageToken={page}'
        data = http_json(url, token=token)
        for doc in data.get('documents', []):
            item = {'__id': doc['name'].rsplit('/', 1)[-1]}
            item.update({k: from_fs(v) for k, v in doc.get('fields', {}).items()})
            out.append(item)
        page = data.get('nextPageToken')
        if not page:
            return out


def expected_step_counts():
    """PDF 학습 페이지 수(표지·뒤표지 제외) — PDF 텍스트가 없으면 None."""
    out = {}
    for book in json.load(open(SRC))['items']:
        path = os.path.join(PDF_DIR, f"{book['id']}.pdf")
        if not os.path.exists(path):
            out[book['id']] = None
            continue
        _n, pages = extract.parse_pdf(path)
        out[book['id']] = len(pages) or None
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--json', action='store_true')
    args = ap.parse_args()

    token = sign_in()
    steps = fetch('listen_repeat_steps', token)
    books = fetch('listen_repeat_books', token)
    book_title = {b['__id']: b.get('title', '') for b in books}
    expect = expected_step_counts()

    problems = []
    notes = []
    korean_only_seen = {}
    by_book = {}
    for s in steps:
        book_id = s.get('book_id')
        by_book.setdefault(book_id, []).append(s)
        label = f"{book_title.get(book_id, book_id)} step{s.get('step_no')}"
        sentences = [str(x) for x in (s.get('sentences') or [])]
        translations = [str(x) for x in (s.get('sentence_translations') or [])]

        if len(sentences) != len(translations):
            problems.append(f'{label}: 문장 {len(sentences)}개 / 뜻 {len(translations)}개 — 개수 불일치')

        for i, text in enumerate(sentences):
            if extract.is_noise(text):
                problems.append(f'{label}: 소제목·안내 문구가 문장에 남음 → {text!r}')
            elif book_id not in KOREAN_ONLY_BOOKS and not extract.is_korean_sentence(text):
                problems.append(f'{label}: 문장 형식이 아님(소제목 의심) → {text!r}')
            if re.match(r'^\d+\.\s', text):
                problems.append(f'{label}: 번호 접두사 중복 → {text!r}')
            if i < len(translations) and translations[i] and not extract.is_english(translations[i]):
                problems.append(f'{label}: 뜻이 영어 문장이 아님 → {translations[i]!r}')

        empty = [i for i, t in enumerate(translations) if not t.strip()]
        if empty and book_id not in KOREAN_ONLY_BOOKS:
            problems.append(f'{label}: 영어 뜻이 빈 문장 {len(empty)}개 → '
                            + ', '.join(repr(sentences[i]) for i in empty))
        elif empty and book_id in KOREAN_ONLY_BOOKS:
            korean_only_seen.setdefault(book_id, 0)
            korean_only_seen[book_id] += len(empty)

        if len(set(sentences)) != len(sentences):
            dup = [x for x in set(sentences) if sentences.count(x) > 1]
            problems.append(f'{label}: 같은 문장 중복 → {dup}')

    for book_id, n in expect.items():
        if n is None:
            continue
        got = len(by_book.get(book_id, []))
        if got != n:
            problems.append(f'{book_title.get(book_id, book_id)}: 단계 {got}개 / 원본 페이지 {n}개 — 단계 수 불일치')

    for book_id, n in korean_only_seen.items():
        notes.append(f'{book_title.get(book_id, book_id)}: 영어 뜻 {n}개 없음 '
                     f'({KOREAN_ONLY_LABEL.get(book_id, "한국어만 있는 교재")})')

    summary = {
        'steps': len(steps),
        'books_with_steps': len([b for b in by_book if b not in ('lr-basics', 'lr-listening')]),
        'sentences': sum(len(s.get('sentences') or []) for s in steps),
        'with_translation': sum(1 for s in steps for t in (s.get('sentence_translations') or []) if str(t).strip()),
        'problems': problems,
        'notes': notes,
    }
    if args.json:
        print(json.dumps(summary, ensure_ascii=False, indent=1))
    else:
        print(f"단계 {summary['steps']}개 · 교재 {summary['books_with_steps']}종 · "
              f"문장 {summary['sentences']}개 · 영어 뜻 {summary['with_translation']}개")
        if problems:
            print(f'\n문제 {len(problems)}건:')
            for p in problems:
                print(' -', p)
        else:
            print('\n문제 0건 — 개수 불일치·소제목 잔존·한/영 밀림·중복·번호 접두사 없음')
        if notes:
            print('\n참고(원본에 영어 뜻이 없는 교재):')
            for n in notes:
                print(' ·', n)
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
