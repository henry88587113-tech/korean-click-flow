#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""구버전(Base44) 말문클릭의 듣고 따라 말하기 교재 17종을 신규 Firebase 로 이식한다.

- 원본: 구버전 앱(Base44 app 6a60dab16fd069c5fec8c6b7)의 ListenRepeatBook 17건(공개 조회분)
  · tool-results/old-listen-books.json 에 저장된 공개 목록을 입력으로 쓴다.
- 각 교재의 Heyzine 플립북 PDF 를 받아 (1) 표지 이미지를 만들고 (2) 페이지별 문장/번역을 뽑아
  listen_repeat_steps 로 만든다(구버전 구조와 동일: 1페이지 = 여러 문장).
- Firestore(korean-click-flow) 에 textbooks / listen_repeat_books / listen_repeat_steps 를 upsert 한다.

실행:
  python3 scripts/migrate_old_listen_books.py [--dry] [--only <book_id>]
"""
import json, os, re, sys, time, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = '/workspace/tool-results/old-listen-books.json'
COVER_DIR = os.path.join(ROOT, 'public', 'covers', 'books')
PDF_DIR = '/workspace/tool-results/old-books-pdf'

PROJECT = 'korean-click-flow'
API_KEY = 'AIzaSyClwPnSFcLPbn3-urvwyhShoa_hBb-QlRQ'
ADMIN_EMAIL = 'admin@malmunclick.com'
ADMIN_PASSWORD = 'MalmunClick2026!'
DB = f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents'

DRY = '--dry' in sys.argv
ONLY = None
if '--only' in sys.argv:
    ONLY = sys.argv[sys.argv.index('--only') + 1]

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}


def http_get(url, timeout=60):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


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


def sign_in():
    req = urllib.request.Request(
        f'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={API_KEY}',
        data=json.dumps({'email': ADMIN_EMAIL, 'password': ADMIN_PASSWORD, 'returnSecureToken': True}).encode(),
        headers={'Content-Type': 'application/json', **UA},
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)['idToken']


def put_doc(token, col, doc_id, data):
    if DRY:
        print(f'   [dry] {col}/{doc_id}')
        return
    body = json.dumps({'fields': {k: fs_value(v) for k, v in data.items()}}).encode()
    req = urllib.request.Request(
        f'{DB}/{col}/{doc_id}', data=body, method='PATCH',
        headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {token}', **UA},
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        r.read()


def resolve_pdf(book):
    thumb = book.get('thumbnail_url') or ''
    candidates = []
    if thumb.endswith('-thumb.jpg'):
        candidates.append(thumb[: -len('-thumb.jpg')])
    url = book.get('webzine_url') or ''
    if url:
        try:
            html = http_get(url, timeout=40).decode('utf-8', 'ignore')
            m = re.search(r'https://cdnm\.heyzine\.com/files/uploaded/(?:v3/)?[0-9a-f]+\.pdf', html)
            if m:
                candidates.append(m.group(0))
            m = re.search(r'"[0-9a-f]{40}\.pdf"', html)
            if m:
                candidates.append('https://cdnm.heyzine.com/files/uploaded/' + m.group(0).strip('"'))
        except Exception as e:
            print('   flippage error', e)
    uniq = []
    for c in candidates:
        if c and c not in uniq:
            uniq.append(c)
    return uniq


BOILER = re.compile(
    r'(말문클릭|MALMUN|반대말을 바꿔|따라 말해 보세요|듣고 따라|소리 내어|세 번 따라|'
    r'^PAGE\b|^p\.\s*\d+$|^Page\b|^[0-9]{1,3}$)',
    re.I,
)
HANGUL = re.compile(r'[가-힣]')
LATIN = re.compile(r'[A-Za-z]')


def korean_sentence(line):
    s = line.strip()
    if not s or len(s) < 2 or len(s) > 90:
        return False
    if not HANGUL.search(s):
        return False
    if BOILER.search(s):
        return False
    # 한글 비중이 충분해야 한다(영어 뜻 줄과 섞인 줄 제외)
    hangul = len(HANGUL.findall(s))
    if hangul < max(2, len(s) * 0.35):
        return False
    return True


def english_sentence(line):
    s = line.strip()
    if not s or len(s) < 3 or len(s) > 120:
        return False
    if HANGUL.search(s):
        return False
    if not LATIN.search(s):
        return False
    words = s.split()
    return len(words) >= 2


def parse_pdf(pdf_path):
    import pymupdf

    doc = pymupdf.open(pdf_path)
    pages = []
    # 표지(1p)와 뒤표지(마지막 1~2p)는 학습 페이지에서 제외
    last_learning = max(1, doc.page_count - 1)
    for idx in range(1, last_learning):
        page = doc[idx]
        raw = page.get_text('text')
        lines = [ln.strip() for ln in raw.split('\n') if ln.strip()]
        # 반복되는 제목줄(같은 줄 2회 이상)은 머리글로 보고 한 번만 남긴다
        seen = {}
        for ln in lines:
            seen[ln] = seen.get(ln, 0) + 1
        dedup = []
        used = set()
        for ln in lines:
            if seen[ln] > 1 and ln in used:
                continue
            used.add(ln)
            dedup.append(ln)
        pairs = []
        # 제목: 가장 짧은 한글 줄(문장부호 없는 것) 우선
        title = ''
        for ln in dedup:
            if HANGUL.search(ln) and len(ln) <= 20 and not re.search(r'[.?!]$', ln) and not BOILER.search(ln):
                title = ln
                break
        i = 0
        consumed = set()
        while i < len(dedup):
            ln = dedup[i]
            if i in consumed or not korean_sentence(ln):
                i += 1
                continue
            if title and ln == title:
                i += 1
                continue
            # 번역은 바로 뒤 1~3줄 안에서 찾는다(중간에 안내문이 끼는 경우가 있다).
            tr = ''
            for j in (1, 2, 3):
                k = i + j
                if k >= len(dedup):
                    break
                cand = dedup[k]
                if english_sentence(cand):
                    tr = cand
                    consumed.add(k)
                    break
                if HANGUL.search(cand) and not BOILER.search(cand):
                    break
            pairs.append((ln, tr))
            i += 1
        if pairs:
            pages.append({'step_no': idx, 'title': title, 'pairs': pairs})
    return doc.page_count, pages


def render_cover(pdf_path, out_path):
    import pymupdf

    doc = pymupdf.open(pdf_path)
    page = doc[0]
    zoom = 900 / max(1, page.rect.width)
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    pix.save(out_path)


def slug_for(book):
    base = book.get('english_title') or book['title']
    s = re.sub(r'[^a-zA-Z0-9]+', '-', base).strip('-').lower()
    s = re.sub(r'-+', '-', s)
    if len(s) < 4:
        s = 'malmun-book-' + book['id'][-6:]
    return s[:60]


def order_for(title, fallback):
    """시리즈 순서: 알파벳 → 왕초보 2~10 → 초급 1·2 → A1-1 → 300단어 → 고급1 → 듣기교재1"""
    t = title
    if '알파벳' in t:
        return 1
    m = re.search(r'왕초보\s*(\d+)\s*권', t)
    if m:
        return int(m.group(1))
    m = re.search(r'초급\s*(\d+)\s*권', t)
    if m:
        return 10 + int(m.group(1))
    if 'A1-1' in t:
        return 13
    if '300단어' in t:
        return 14
    if '고급' in t:
        return 15
    if '듣기교재' in t:
        return 16
    return 20 + int(fallback or 0)


def level_for(title):
    t = title
    if '왕초보' in t or '초보' in t or '알파벳' in t or '300단어' in t:
        return 'beginner', '초급'
    if '초급' in t or 'A1' in t:
        return 'elementary', '초급'
    if '중급' in t:
        return 'intermediate', '중급'
    if '고급' in t:
        return 'advanced', '고급'
    return 'beginner', '초급'


def main():
    books = json.load(open(SRC))['items']
    # 구버전 백업(2026-10-24)에만 남아 있는 단계 — PDF 텍스트 추출이 안 되는 교재 보완용
    backup_steps = {}
    try:
        bk = json.load(open(os.path.join(ROOT, 'docs', 'backup_listenrepeat_before_a1_1_2026-10-24.json')))
        for s in bk.get('steps', []):
            backup_steps.setdefault(s['book_id'], []).append(s)
    except Exception as e:
        print('backup load failed', e)
    if ONLY:
        books = [b for b in books if b['id'] == ONLY]
    os.makedirs(PDF_DIR, exist_ok=True)
    token = None if DRY else sign_in()
    now = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
    total_steps = 0

    for book in books:
        title = book['title'].strip()
        print('==', title)
        pdf_candidates = resolve_pdf(book)
        pdf_path = os.path.join(PDF_DIR, f"{book['id']}.pdf")
        if pdf_candidates and not os.path.exists(pdf_path):
            for pdf_url in pdf_candidates:
                try:
                    data = http_get(pdf_url, timeout=90)
                    open(pdf_path, 'wb').write(data)
                    print('   pdf', len(data), 'bytes')
                    break
                except Exception as e:
                    print('   pdf candidate failed', str(e)[:60], pdf_url[-40:])
        slug = slug_for(book)
        cover_rel = f'./covers/books/{slug}.jpg'
        cover_abs = os.path.join(ROOT, 'public', 'covers', 'books', f'{slug}.jpg')

        pages = []
        page_count = 0
        if os.path.exists(pdf_path):
            try:
                page_count, pages = parse_pdf(pdf_path)
                if not os.path.exists(cover_abs):
                    render_cover(pdf_path, cover_abs)
                print(f'   pages={page_count} steps={len(pages)} sentences={sum(len(p["pairs"]) for p in pages)}')
            except Exception as e:
                print('   parse failed', e)

        # 표지: PDF 1페이지를 렌더한 이미지가 있으면 그것, 없으면 구버전 썸네일, 그것도 없으면 빈 값(placeholder)
        cover_exists = os.path.exists(cover_abs)
        cover_value = cover_rel if cover_exists else (book.get('thumbnail_url') or '')
        print('   cover:', cover_value or '(placeholder)')
        level, level_label = level_for(title)

        # PDF 텍스트가 없는 교재는 구버전 백업 단계로 보완한다.
        if not pages and backup_steps.get(book['id']):
            for s in sorted(backup_steps[book['id']], key=lambda x: x.get('step_number') or 0):
                sents = [str(x).strip() for x in (s.get('sentences') or []) if str(x).strip()]
                if not sents:
                    continue
                pages.append({
                    'step_no': int(s.get('step_number') or len(pages) + 1),
                    'title': s.get('title') or '',
                    'pairs': [(x, '') for x in sents],
                })
            print('   backup steps used:', len(pages))
        # 1) 듣기 교재
        book_doc = {
            'title': title,
            'english_title': book.get('english_title') or '',
            'description': book.get('description') or '',
            'textbook_id': '',
            'textbook_title': '',
            'textbook_cover_url': '',
            'thumbnail_url': cover_value,
            'webzine_url': book.get('webzine_url') or '',
            'step_count': len(pages),
            'sort_order': float(order_for(title, book.get('sort_order'))),
            'active': True,
            'show_in_listen_library': True,
            'enable_from_first_page': False,
            'schema_version': 1.0,
            'created_date': now,
            'updated_date': now,
        }
        put_doc(token, 'listen_repeat_books', book['id'], book_doc)

        # 2) 단계(페이지) — 구버전과 동일: 한 페이지에 여러 문장
        for p in pages:
            doc = {
                'book_id': book['id'],
                'step_no': p['step_no'],
                'title': p['title'],
                'korean_text': p['pairs'][0][0],
                'translation': p['pairs'][0][1],
                'sentences': [a for a, _ in p['pairs']],
                'sentence_translations': [b for _, b in p['pairs']],
                'language': 'ko',
                'created_date': now,
                'updated_date': now,
            }
            put_doc(token, 'listen_repeat_steps', f"{book['id']}-{p['step_no']}", doc)
            total_steps += 1

        # 3) 교재 라이브러리 카드
        tb_doc = {
            'slug': slug,
            'title': title,
            'subtitle': book.get('english_title') or (book.get('description') or '')[:60],
            'subject': '회화',
            'level': level,
            'level_label': level_label,
            'book_type': 'speaking',
            'series_name': '말문클릭 듣고 따라 말하기',
            'cover_image_url': cover_value,
            'viewer_type': 'heyzine',
            'reader_url': book.get('webzine_url') or '',
            'access_type': 'free',
            'status': 'published',
            'is_published': True,
            'published_at': book.get('created_date') or now,
            'sort_order': float(order_for(title, book.get('sort_order'))),
            'view_count': 0,
            'description': book.get('description') or '',
            'page_count': page_count,
            'listen_repeat_book_id': book['id'],
        }
        put_doc(token, 'textbooks', slug, tb_doc)

    print('done. steps written:', total_steps)


if __name__ == '__main__':
    main()
