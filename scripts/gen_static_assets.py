#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""말문클릭 정적 자료 생성 — 모의고사 문제지 PDF + 교재 웹진 HTML.

- public/exams/mock-1.pdf : 20문항 문제지(A4 2쪽)
- public/textbooks/*.html : 교재 4종(웹진형 뷰어 iframe용)
"""
import json, os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = '/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf'
FONT_BOLD = '/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Bold.otf'
if not os.path.exists(FONT_BOLD):
    FONT_BOLD = FONT

banks = json.load(open(os.path.join(ROOT, 'src/api/content/banks.json'), encoding='utf-8'))
exam = banks['exams'][0]

W, H = 1240, 1754  # A4 @150dpi
MARGIN = 110


def wrap(draw, text, font, max_width):
    lines = []
    for raw in text.split('\n'):
        line = ''
        for ch in raw:
            if draw.textlength(line + ch, font=font) <= max_width:
                line += ch
            else:
                lines.append(line)
                line = ch
        lines.append(line)
    return lines


def render_exam():
    pages = []
    qs = exam['questions']
    title_font = ImageFont.truetype(FONT_BOLD, 44)
    sub_font = ImageFont.truetype(FONT, 26)
    q_font = ImageFont.truetype(FONT_BOLD, 28)
    body_font = ImageFont.truetype(FONT, 27)

    per_page = 10
    for page_no in range(0, len(qs), per_page):
        img = Image.new('RGB', (W, H), 'white')
        d = ImageDraw.Draw(img)
        y = MARGIN
        d.text((MARGIN, y), exam['title'], font=title_font, fill='#111827')
        y += 60
        d.text((MARGIN, y), f"{exam['round_label']} · {exam['question_count']}문항 · {exam['duration_minutes']}분 · 100점", font=sub_font, fill='#4b5563')
        y += 40
        d.line([(MARGIN, y), (W - MARGIN, y)], fill='#d1d5db', width=3)
        y += 34
        for q in qs[page_no:page_no + per_page]:
            d.text((MARGIN, y), f"{q['no']}.", font=q_font, fill='#1d4ed8')
            x = MARGIN + 60
            for line in wrap(d, q['prompt'], body_font, W - x - MARGIN):
                d.text((x, y), line, font=body_font, fill='#111827')
                y += 38
            y += 6
            for i, opt in enumerate(q['options']):
                marker = ['①', '②', '③', '④'][i]
                d.text((x + 8, y), f"{marker} {opt}", font=body_font, fill='#374151')
                y += 36
            y += 20
            if y > H - MARGIN - 80:
                break
        d.text((MARGIN, H - 70), f"- {page_no // per_page + 1}쪽 -", font=sub_font, fill='#9ca3af')
        pages.append(img)

    os.makedirs(os.path.join(ROOT, 'public/exams'), exist_ok=True)
    out = os.path.join(ROOT, 'public/exams/mock-1.pdf')
    pages[0].save(out, save_all=True, append_images=pages[1:], resolution=150)
    print('pdf', out, os.path.getsize(out))


BOOKS = [
    {
        'slug': 'korean-basics-1',
        'title': '말문클릭 한국어 기초 1',
        'subtitle': '인사와 일상 표현',
        'level': 'beginner',
        'pages': [
            ('1과 · 인사', '안녕하세요?', ['안녕하세요? — Hello (polite)',
                                      '감사합니다. — Thank you.',
                                      '죄송합니다. — I am sorry.',
                                      '처음 뵙겠습니다. — Nice to meet you for the first time.']),
            ('2과 · 자기소개', '저는 학생이에요.', ['저는 학생이에요. — I am a student.',
                                            '제 이름은 민수예요. — My name is Minsu.',
                                            '한국에서 왔어요. — I am from Korea.',
                                            '한국어를 공부해요. — I study Korean.']),
            ('3과 · 일상', '매일 아침 커피를 마셔요.', ['아침에 커피를 마셔요. — I drink coffee in the morning.',
                                                '주말에 영화를 봐요. — I watch movies on weekends.',
                                                '친구를 만나요. — I meet a friend.',
                                                '집에서 쉬어요. — I rest at home.']),
        ],
    },
    {
        'slug': 'korean-conversation-2',
        'title': '말문클릭 한국어 회화 2',
        'subtitle': '일상 대화와 감정 표현',
        'level': 'intermediate',
        'pages': [
            ('1과 · 약속', '시간이 있으면 같이 점심을 먹을까요?', ['시간이 있으면 같이 점심을 먹을까요? — If you have time, shall we have lunch?',
                                                     '이번 주말에 무엇을 할 계획이에요? — What are your plans this weekend?',
                                                     '약속을 미리 정해 두는 게 좋아요. — It is better to set an appointment in advance.']),
            ('2과 · 문제 해결', '생각보다 어렵지 않았어요.', ['생각보다 어렵지 않았어요. — It was not as difficult as I thought.',
                                                '다시 한번 이야기해 볼까요? — Shall we talk about it once more?',
                                                '제가 도와드릴게요. — I will help you.']),
            ('3과 · 감정', '조금 긴장되지만 재미있어요.', ['조금 긴장되지만 재미있어요. — I am a bit nervous but it is fun.',
                                              '정말 고마워요. — Thank you so much.',
                                              '너무 피곤해서 일찍 잤어요. — I was so tired that I went to bed early.']),
        ],
    },
    {
        'slug': 'korean-business-3',
        'title': '말문클릭 비즈니스 한국어',
        'subtitle': '회의·이메일 표현',
        'level': 'advanced',
        'pages': [
            ('1과 · 회의', '회의를 시작하겠습니다.', ['회의를 시작하겠습니다. — Let us begin the meeting.',
                                            '의견 있으시면 말씀해 주세요. — Please share your opinion if you have one.',
                                            '다음 안건으로 넘어가겠습니다. — We will move on to the next agenda item.']),
            ('2과 · 협상', '서로 조금씩 양보하는 것이 중요합니다.', ['서로 조금씩 양보하는 것이 중요합니다. — It is important that each side yields a little.',
                                                '납기 일정은 조정이 가능합니다. — The delivery schedule can be adjusted.',
                                                '검토 후에 다시 연락드리겠습니다. — I will contact you again after reviewing.']),
            ('3과 · 이메일', '검토 후 회신 부탁드립니다.', ['검토 후 회신 부탁드립니다. — Please reply after reviewing.',
                                              '첨부 파일을 확인해 주세요. — Please check the attached file.',
                                              '일정을 조정해야 할 것 같습니다. — It seems we need to adjust the schedule.']),
        ],
    },
    {
        'slug': 'korean-topik-listening',
        'title': '말문클릭 듣기 집중 교재',
        'subtitle': '받아쓰기·듣기 훈련',
        'level': 'beginner',
        'pages': [
            ('1단원 · 짧은 문장', '오늘 날씨가 정말 좋아요.', ['오늘 날씨가 정말 좋아요. — The weather is really nice today.',
                                                '물 한 잔 주세요. — Please give me a glass of water.',
                                                '지금 어디에 가요? — Where are you going now?']),
            ('2단원 · 대화', '내일 친구를 만나요.', ['내일 친구를 만나요. — I am meeting a friend tomorrow.',
                                          '주말에 영화를 봐요. — I watch a movie on the weekend.',
                                          '한국어 발음이 어려워요. — Korean pronunciation is difficult.']),
        ],
    },
]


def render_books():
    os.makedirs(os.path.join(ROOT, 'public/textbooks'), exist_ok=True)
    for book in BOOKS:
        pages_html = ''
        for i, (title, headline, lines) in enumerate(book['pages']):
            rows = ''.join(f'<li>{line}</li>' for line in lines)
            pages_html += f'''
      <section class="page">
        <div class="badge">Page {i + 1}</div>
        <h2>{title}</h2>
        <p class="headline">{headline}</p>
        <ul>{rows}</ul>
        <div class="listen">🔊 위 문장을 소리 내어 세 번 따라 읽어 보세요.</div>
      </section>'''
        html = f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="google" content="notranslate" />
<title>{book['title']}</title>
<style>
  :root {{ color-scheme: light; }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; font-family: 'Noto Sans KR', -apple-system, BlinkMacSystemFont, 'Malgun Gothic', sans-serif;
         background: #eef2f7; color: #0f172a; }}
  .cover {{ background: linear-gradient(135deg,#1d4ed8,#3b82f6); color: #fff; padding: 48px 32px; }}
  .cover h1 {{ margin: 8px 0; font-size: 30px; }}
  .cover p {{ margin: 0; opacity: .9; }}
  .pages {{ padding: 24px; max-width: 860px; margin: 0 auto; }}
  .page {{ background: #fff; border-radius: 20px; padding: 28px; margin-bottom: 20px;
          box-shadow: 0 8px 24px rgba(15,23,42,.08); }}
  .badge {{ display: inline-block; font-size: 12px; font-weight: 700; color: #1d4ed8;
           background: #dbeafe; border-radius: 999px; padding: 4px 10px; }}
  h2 {{ margin: 12px 0 4px; font-size: 20px; }}
  .headline {{ font-size: 24px; font-weight: 800; color: #1e293b; margin: 8px 0 18px; }}
  ul {{ margin: 0; padding-left: 0; list-style: none; }}
  li {{ padding: 10px 14px; background: #f8fafc; border-radius: 12px; margin-bottom: 8px;
       font-size: 17px; line-height: 1.5; }}
  .listen {{ margin-top: 16px; padding: 12px 14px; background: #ecfdf5; color: #047857;
             border-radius: 12px; font-size: 14px; font-weight: 600; }}
</style>
</head>
<body>
  <header class="cover">
    <div style="font-size:13px;letter-spacing:.14em;font-weight:700">말문클릭 MALMUN CLICK</div>
    <h1>{book['title']}</h1>
    <p>{book['subtitle']} · {book['level']}</p>
  </header>
  <main class="pages">{pages_html}
  </main>
</body>
</html>'''
        out = os.path.join(ROOT, 'public/textbooks', f"{book['slug']}.html")
        open(out, 'w', encoding='utf-8').write(html)
        print('book', out, os.path.getsize(out))


if __name__ == '__main__':
    render_exam()
    render_books()
