#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""듣고 따라 말하기 단계(listen_repeat_steps)의 소제목 노이즈·한/영 밀림을 원본 PDF 기준으로 전수 교정한다.

배경
- 구버전 이식(`migrate_old_listen_books.py`)이 PDF 줄을 단순 순서로만 읽어서
  · `현재·과거·긍정·부정·질문 즉시 말하기`, `짧은 문장 3개를 말해 보세요.`,
    `질문 듣기 → 긍정·부정으로 대답하기`, `긍정문 · 부정문 · 의문문 반복 연습` 같은
    소제목·안내 문구가 문장으로 섞이고,
  · 그 줄이 한국어 문장과 영어 뜻 사이에 끼어 한/영 짝이 한 칸씩 밀렸다.
  (예: `2. 저는 일찍 잤어요.` 의 뜻이 `3. 현재·과거·긍정·부정·질문 즉시 말하기`에 붙음)
- 원본 PDF 텍스트가 없는 교재(알파벳·듣기교재 1)는 구버전 백업 단계를 그대로 둔다.

사용:
  python3 scripts/repair_listen_repeat_steps.py --dry       # 바뀔 내용만 확인
  python3 scripts/repair_listen_repeat_steps.py             # Firestore 반영
  python3 scripts/repair_listen_repeat_steps.py --book <book_id>
"""
import argparse
import json
import os
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import listen_repeat_extract as extract  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = '/workspace/tool-results/old-listen-books.json'
PDF_DIR = '/workspace/tool-results/old-books-pdf'

PROJECT = 'korean-click-flow'
API_KEY = 'AIzaSyClwPnSFcLPbn3-urvwyhShoa_hBb-QlRQ'
ADMIN_EMAIL = os.environ.get('MALMUNCLICK_ADMIN_EMAIL', '')
ADMIN_PASSWORD = os.environ.get('MALMUNCLICK_ADMIN_PASSWORD', '')
DB = f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents'
UA = {'User-Agent': 'Mozilla/5.0'}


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


def fs_value(v):
    if v is None:
        return {'nullValue': None}
    if isinstance(v, bool):
        return {'booleanValue': v}
    if isinstance(v, str):
        return {'stringValue': v}
    if isinstance(v, int):
        return {'integerValue': str(v)}
    if isinstance(v, float):
        return {'doubleValue': v}
    if isinstance(v, list):
        return {'arrayValue': {'values': [fs_value(x) for x in v]}}
    if isinstance(v, dict):
        return {'mapValue': {'fields': {k: fs_value(x) for k, x in v.items()}}}
    return {'stringValue': str(v)}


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


def fetch_steps(token):
    steps = {}
    page = None
    while True:
        url = f'{DB}/listen_repeat_steps?pageSize=300'
        if page:
            url += f'&pageToken={page}'
        data = http_json(url, token=token)
        for doc in data.get('documents', []):
            doc_id = doc['name'].rsplit('/', 1)[-1]
            steps[doc_id] = {k: from_fs(v) for k, v in doc.get('fields', {}).items()}
        page = data.get('nextPageToken')
        if not page:
            return steps


def patch_step(token, doc_id, doc):
    body = {'fields': {k: fs_value(v) for k, v in doc.items()}}
    http_json(f'{DB}/listen_repeat_steps/{doc_id}', body, method='PATCH', token=token)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--book')
    args = ap.parse_args()

    books = json.load(open(SRC))['items']
    if args.book:
        books = [b for b in books if b['id'] == args.book]

    token = sign_in()
    current = fetch_steps(token)
    now = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())

    total_changed = 0
    removed_noise = 0
    for book in books:
        pdf_path = os.path.join(PDF_DIR, f"{book['id']}.pdf")
        if not os.path.exists(pdf_path):
            print(f'== {book["title"]}  (PDF 없음 — 백업 단계 유지)')
            continue
        _pages, pages = extract.parse_pdf(pdf_path)
        if not pages:
            print(f'== {book["title"]}  (텍스트 추출 불가 — 백업 단계 유지)')
            continue
        print(f'== {book["title"]}: {len(pages)}단계')
        for page in pages:
            doc_id = f"{book['id']}-{page['step_no']}"
            old = current.get(doc_id)
            sentences = [a for a, _ in page['pairs']]
            translations = [b for _, b in page['pairs']]
            doc = {
                'book_id': book['id'],
                'step_no': page['step_no'],
                'title': page['title'],
                'korean_text': sentences[0],
                'translation': translations[0],
                'sentences': sentences,
                'sentence_translations': translations,
                'language': 'ko',
                'created_date': (old or {}).get('created_date') or now,
                'updated_date': now,
            }
            if old and all(old.get(k) == v for k, v in doc.items() if k != 'updated_date'):
                continue
            total_changed += 1
            if old:
                dropped = [s for s in (old.get('sentences') or []) if s not in sentences]
                removed_noise += len(dropped)
                print(f'   step{page["step_no"]:>3} {old.get("title")!r} → {page["title"]!r} '
                      f'(문장 {len(old.get("sentences") or [])}→{len(sentences)})')
                for s in dropped:
                    print(f'        - {s}')
            else:
                print(f'   step{page["step_no"]:>3} 신규 ({len(sentences)}문장)')
            if not args.dry:
                patch_step(token, doc_id, doc)
    print(f'\n교정 {"(dry) " if args.dry else ""}단계 {total_changed}건, 문장에서 뺀 줄 {removed_noise}줄')


if __name__ == '__main__':
    main()
