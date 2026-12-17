/**
 * aiHelpSite.js — 말문클릭(korean-click-flow) 💬 AI 안내 도우미 지식 (2026-12-17 v3)
 *
 * 엔진은 `aiHelpWidget.js`. 여기에는 이 사이트의 링크·사실(FACT SHEET)·질문 칩·내장 FAQ 만 둔다.
 *  · 사이트는 HashRouter 라서 내부 화면은 `#/topik-game` 처럼 # 뒤 경로로 보낸다.
 *  · FACTS는 실제 소스(App.jsx 라우트 · SiteHeader · AdminSidebar)에서 확인한 것만 적는다.
 *  · 가격·날짜는 적지 않는다. 화면에 있는 안내로 보내는 것이 원칙(요금은 국가별로 달라진다).
 */
export const AI_HELP_SITE = {
  apiSite: 'malmun',
  url: 'https://henry88587113-tech.github.io/korean-click-flow/',
  hashRoutes: true,
  name: { ko: '말문클릭', en: 'Malmun Click' },
  links: {
    games: { ko: '게임 학습', en: 'All games', href: '#/games' },
    aiTutor: { ko: 'AI 선생님 민준', en: 'AI teacher Minjun', href: '#/ai-tutor' },
    topik: { ko: 'TOPIK 실전 게임', en: 'TOPIK practice game', href: '#/topik-game' },
    escape: { ko: '한국어 방탈출', en: 'Korean escape room', href: '#/escape' },
    textbooks: { ko: '교재', en: 'Textbooks', href: '#/textbooks' },
    listenRepeat: { ko: '듣고 따라 말하기', en: 'Listen & repeat', href: '#/listen-repeat-books' },
    wrongNotebook: { ko: '오답노트', en: 'Wrong-answer notebook', href: '#/wrong-notebook' },
    myLearning: { ko: '내 학습', en: 'My learning', href: '#/my-learning' },
    exams: { ko: '한국어 시험', en: 'Korean exams', href: '#/korean-exams' },
    levelTest: { ko: '레벨 테스트', en: 'Level test', href: '#/level-test' },
    classes: { ko: '수업 안내', en: 'Lesson guide', href: '#/classes' },
    apply: { ko: '수업 신청', en: 'Apply for lessons', href: '#/apply' },
    rankings: { ko: '랭킹', en: 'Rankings', href: '#/rankings' },
    support: { ko: '고객센터', en: 'Help center', href: '#/support' },
    premium: { ko: '유료 이용 안내', en: 'Paid plan', href: '#/premium' },
    login: { ko: '로그인·회원가입', en: 'Log in / sign up', href: '#/login' },
    register: { ko: '회원가입', en: 'Sign up', href: '#/register' },
    admin: { ko: '관리자 화면', en: 'Admin', href: '#/admin' },
    academy: { ko: '학원(원장) 로그인', en: 'Academy login', href: '#/academy' },
    academyDashboard: { ko: '학원 대시보드', en: 'Academy dashboard', href: '#/academy/dashboard' },
    notices: { ko: '공지사항', en: 'Notices', href: '#/notices' },
    reviews: { ko: '후기', en: 'Reviews', href: '#/reviews' },
    tv: { ko: '말문클릭 TV', en: 'Malmun Click TV', href: '#/tv' },
    practice: { ko: '내 문제 만들기', en: 'Build practice', href: '#/practice' },
    guide: {
      ko: '30초 사용 가이드',
      en: '30-second guide',
      href: 'https://henry88587113-tech.github.io/battlelingo-learn/guide/malmun.html',
    },
    battlelingo: { ko: '배틀링고 대회', en: 'BattleLingo tournaments', href: 'https://battlelingo.com' },
  },
  facts: [
    '- 말문클릭은 외국인·한국어 학습자를 위한 한국어 학습 사이트다. 주소는 henry88587113-tech.github.io/korean-click-flow 이다.',
    '- 위쪽 메뉴: 홈, 게임 학습(#/games), 교재(#/textbooks), 수업 안내(#/classes), 수업 신청(#/apply), 랭킹(#/rankings), 고객센터(#/support). 로그인하면 내 학습(#/my-learning)·오답노트(#/wrong-notebook) 메뉴가 함께 보인다.',
    '- AI 한국어 선생님 민준(#/ai-tutor): 상황(자기소개, 카페 주문, 길 묻기, TOPIK 말하기 등)을 고르고 말하면 조사·높임말·맞춤법 실수를 그 자리에서 고쳐 준다. 무료 체험은 5회다.',
    '- 예약 전화: #/ai-tutor 화면에서 시간을 예약하면 민준 선생님이 그 시간에 먼저 전화를 건다(관리자가 배정하는 회원 통화도 있다).',
    '- 게임 학습(#/games)에는 타이핑, 동사 타이핑, 빈칸 채우기, 문장 나열, 티키타카, 듣기, 듣기 받아쓰기, 이미지 단어 찾기, 문장 변신, 단어 매칭, 낱말 퍼즐, 맞는 문장·틀린 문장 찾기 등이 있고 난이도는 초급·중급·고급이다.',
    '- TOPIK 실전 게임(#/topik-game)은 TOPIK I·II 유형 문제를 타이머로 풀고 해설과 오답 복습까지 하는 화면이다. 한국어 시험(#/korean-exams)과 레벨 테스트(#/level-test)는 따로 있다.',
    '- 한국어 방탈출(#/escape)은 문제은행 466문항으로 미로의 문을 풀며 탈출하는 게임이다. 혼자서도, 여러 명이 함께도 할 수 있다.',
    '- 오답노트(#/wrong-notebook)에는 틀린 문제·틀린 문장이 모여 다시 풀 수 있다.',
    '- 교재(#/textbooks)에서 교재를 골라 문장별로 읽고 듣고 따라 말한다. 듣고 따라 말하기(#/listen-repeat-books)는 단계별 문장을 듣고 따라 말하는 전용 화면이다.',
    '- 교사·원장 기능은 관리자 화면(#/admin)에 모여 있다: 교재 관리(신규 교재 등록), 문제은행, 시험 관리, 듣고 따라 말하기 교재, 학생증·시험·수료증, 알림 발송, 랭킹·후기 관리. 관리자 계정으로 로그인해야 보인다.',
    '- 학원(원장)은 #/academy 에서 학원 코드로 로그인한 뒤 학원 대시보드(#/academy/dashboard)에서 학생·학습 현황을 본다. 학원 도입 문의는 고객센터(#/support)로 남긴다.',
    '- 학생증·수료증은 발급된 번호·QR로 진위확인을 할 수 있다(#/verify/student-card/:code, #/verify/certificate/:code).',
    '- AI 대화는 무료 5회 뒤 유료 안내(#/premium)로 이어진다. 게임·교재·랭킹은 무료로 쓸 수 있다.',
    '- 수업은 수업 안내(#/classes)를 보고 수업 신청(#/apply)에서 신청한다. 요금은 국가·기간에 따라 달라서 화면 안내와 상담으로 정한다.',
    '- 고객센터(#/support)에는 자주 묻는 질문과 1:1 문의가 있고, 공지사항(#/notices), 후기(#/reviews), 환불 정책 페이지도 있다.',
    '- 말문클릭 TV(#/tv)에서 영상으로 배울 수 있고, 내 문제 만들기(#/practice)로 연습 문제를 만들 수 있다.',
    '- 게임 화면에는 🐛 문항 신고 버튼이 있다. 한 번 누르면 지금 보고 있는 문제가 그대로 접수되어(1초 문항 신고) 관리자가 확인한다.',
    '- 사이트 오류·불편은 화면 오른쪽 아래 🐛 버그 신고 버튼으로 알리면 지금 화면 주소와 함께 개발팀에 전달된다.',
    '- 로그인·회원가입은 #/login, #/register 에서 한다. 로그인하면 대화 기록과 학습 기록이 저장된다.',
    '- 말문클릭에는 공개 대회 참가 메뉴가 없다. 공개 대회는 자매 사이트 배틀링고(battlelingo.com)에서 열린다.',
  ].join('\n'),
  introLinks: ['guide'],
  guideLinks: ['games', 'aiTutor', 'textbooks', 'support'],
  fallbackLinks: ['support', 'guide'],
  unknown: {
    ko: '그 부분은 제가 화면 기준으로 딱 잘라 말하기 어려워요. 대신 가장 많이 찾으시는 곳을 아래에 바로 걸어 뒀어요 — 어느 쪽이 궁금하세요?',
    en: "I can't pin that down from the screen, but these are the places people look for most — which one do you need?",
  },
  chips: [
    { ko: '교재나 문제는 어떻게 올려요?', en: 'How do I upload textbooks or questions?' },
    { ko: 'AI 선생님 전화는 어디서 해요?', en: 'Where is the AI phone call?' },
    { ko: 'TOPIK 실전 어디 있어요?', en: 'Where is the TOPIK game?' },
    { ko: '방탈출 혼자 할 수 있어요?', en: 'Can I play the escape room alone?' },
  ],
  intents: [
    {
      id: 'upload',
      strong: ['교재 업로드', '문제 업로드', '업로드', '교재 등록', '올리는', '올리려', '올려', '등록하려'],
      keywords: {
        ko: ['교재', '문제', '엑셀', 'csv', 'pdf', '사진', '이미지', '올리', '넣', '등록', '업로드', '문제은행'],
        en: ['upload', 'add questions', 'csv', 'excel', 'pdf', 'photo', 'image', 'question bank'],
      },
      answer: {
        ko: '교재와 문제 올리기는 관리자 계정으로 [관리자 화면]에 들어간 뒤 왼쪽에서 [교재 관리] → [신규 교재 등록]으로 교재를 만들고, 문제는 [문제은행]에서 넣습니다. 선생님 계정으로 로그인되어 있나요?',
        en: 'Sign in as an admin, open the admin screen, then Textbook management → New textbook, and add questions in the question bank. Are you signed in as a teacher?',
      },
      links: ['admin', 'support'],
      followups: {
        ko: ['문제은행은 어디예요?', '관리자 계정이 없어요'],
        en: ['Where is the question bank?', 'I have no admin account'],
      },
    },
    {
      id: 'call',
      strong: ['예약 전화', '전화', '통화'],
      keywords: {
        ko: ['전화', '예약', '통화', '콜', '먼저 전화', '걸어'],
        en: ['call', 'phone', 'reservation', 'schedule a call'],
      },
      answer: {
        ko: '예약 전화는 [AI 선생님 민준] 화면에서 시간을 예약하면 민준 선생님이 그 시간에 먼저 전화를 걸어 줍니다. 마이크만 허용하면 바로 한국어로 대화할 수 있어요. 몇 시가 편하세요?',
        en: 'Book a time on the AI teacher page and Minjun calls you first at that time — just allow the microphone. What time suits you?',
      },
      links: ['aiTutor', 'guide'],
      followups: {
        ko: ['AI 대화 무료 체험 몇 회?', '마이크가 안 돼요'],
        en: ['How many free trials?', 'Microphone not working'],
      },
    },
    {
      id: 'ai-tutor',
      strong: ['ai 선생님', '민준', '아바타'],
      keywords: {
        ko: ['ai', '아바타', '대화', '말하기', '회화', '민준', '선생님', '한국어로'],
        en: ['ai', 'avatar', 'tutor', 'speaking', 'talk', 'conversation', 'minjun'],
      },
      answer: {
        ko: 'AI 선생님 민준은 [AI 선생님 민준] 화면에서 상황을 고르고 바로 말해 볼 수 있어요. 조사·높임말·맞춤법을 그 자리에서 고쳐 주고, 무료 체험은 5회입니다 — 어떤 상황으로 연습해 볼까요?',
        en: 'Open AI teacher Minjun, pick a situation and start speaking — he corrects particles, honorifics and spelling. 5 free tries. Which situation shall we practise?',
      },
      links: ['aiTutor', 'guide'],
      followups: {
        ko: ['무료 체험 몇 회예요?', '예약 전화도 되나요?'],
        en: ['How many free trials?', 'Can Minjun call me?'],
      },
    },
    {
      id: 'trial',
      strong: ['무료 체험', '몇 회', '체험'],
      keywords: {
        ko: ['무료', '체험', '몇 회', '횟수', '제한', '잠금'],
        en: ['free', 'trial', 'how many times', 'limit'],
      },
      answer: {
        ko: 'AI 대화 무료 체험은 5회예요. 5회를 다 쓰면 [유료 이용 안내]가 뜨고, 게임·교재·랭킹은 계속 무료로 쓰실 수 있습니다.',
        en: 'Free AI conversations: 5, then the paid plan notice appears. Games, textbooks and rankings stay free.',
      },
      links: ['aiTutor', 'premium'],
      followups: {
        ko: ['수업도 있나요?', '게임은 무료인가요?'],
        en: ['Do you have lessons?', 'Are games free?'],
      },
    },
    {
      id: 'topik',
      strong: ['topik', '토픽'],
      keywords: {
        ko: ['topik', '토픽', '시험', '실전', '문제', '말하기 시험'],
        en: ['topik', 'exam', 'test', 'practice questions'],
      },
      answer: {
        ko: 'TOPIK은 [TOPIK 실전 게임]에서 연습할 수 있어요. TOPIK I·II 유형을 타이머로 풀고 해설과 오답 복습까지 이어지고, 시험지 형태로 보려면 [한국어 시험]을 쓰시면 됩니다. 몇 급을 준비하세요?',
        en: 'Practise in the TOPIK game — TOPIK I and II style with a timer, explanations and wrong-answer review. Korean exams has full paper-style tests. Which level are you preparing?',
      },
      links: ['topik', 'exams'],
      followups: {
        ko: ['레벨 테스트도 있어요?', '오답은 어디서 봐요?'],
        en: ['Is there a level test?', 'Where do I see wrong answers?'],
      },
    },
    {
      id: 'games',
      strong: ['게임'],
      keywords: {
        ko: ['게임', '타이핑', '듣기', '받아쓰기', '단어', '문장', '퍼즐'],
        en: ['game', 'games', 'typing', 'listening', 'dictation', 'word', 'puzzle'],
      },
      answer: {
        ko: '[게임 학습]에서 타이핑·빈칸 채우기·문장 나열·듣기·받아쓰기·단어 매칭·낱말 퍼즐 같은 게임을 초급·중급·고급으로 골라 할 수 있어요. 틀린 문제는 [오답노트]에 자동으로 쌓입니다 — 어떤 게임부터 해 볼까요?',
        en: 'All games has typing, fill-in-the-blank, sentence order, listening, dictation, word matching and puzzles at three levels. Wrong answers collect in the notebook. Which one first?',
      },
      links: ['games', 'wrongNotebook'],
      followups: {
        ko: ['오답노트는 어떻게 봐요?', '레벨 테스트 먼저 할까요?'],
        en: ['How does the notebook work?', 'Should I take the level test?'],
      },
    },
    {
      id: 'escape',
      strong: ['방탈출', '미로'],
      keywords: {
        ko: ['방탈출', '미로', '탈출', '문', '혼자'],
        en: ['escape', 'maze', 'alone', 'solo'],
      },
      answer: {
        ko: '[한국어 방탈출]은 문제은행 466문항으로 미로의 문을 하나씩 풀며 탈출하는 게임이에요. 혼자서도 바로 시작할 수 있고, 친구와 방을 만들어 함께 할 수도 있습니다.',
        en: 'The Korean escape room uses 466 questions to unlock maze doors — start alone right away, or make a room and play with friends.',
      },
      links: ['escape', 'games'],
      followups: {
        ko: ['방 코드는 어떻게 만들어요?', '게임 다른 것도 있어요?'],
        en: ['How do I make a room?', 'What other games are there?'],
      },
    },
    {
      id: 'wrong',
      strong: ['오답노트', '틀린 문제'],
      keywords: {
        ko: ['오답', '틀린', '다시 풀', '복습'],
        en: ['wrong answer', 'mistake', 'review'],
      },
      answer: {
        ko: '틀린 문제와 틀린 문장은 [오답노트]에 모여요. 게임을 마친 화면에서도 바로 들어갈 수 있고, 여기서 다시 풀며 복습하면 됩니다.',
        en: 'Wrong questions and sentences collect in the notebook, and you can open it right from the game result screen.',
      },
      links: ['wrongNotebook', 'games'],
      followups: {
        ko: ['게임 학습 어디서 해요?', '내 학습 기록도 보여요?'],
        en: ['Where are the games?', 'Can I see my records?'],
      },
    },
    {
      id: 'textbook',
      strong: ['교재', '따라 말하기'],
      keywords: {
        ko: ['교재', '책', '듣기', '따라 말', '문장'],
        en: ['textbook', 'book', 'listening', 'repeat'],
      },
      answer: {
        ko: '[교재]에서 교재를 골라 문장별로 읽고 듣고 따라 말할 수 있어요. 단계별로 듣고 따라 말하는 전용 화면은 [듣고 따라 말하기]에 있습니다.',
        en: 'Pick a textbook and read, listen and repeat sentence by sentence — Listen & repeat has the step-by-step version.',
      },
      links: ['textbooks', 'listenRepeat'],
      followups: {
        ko: ['교재를 새로 올릴 수 있어요?', '게임 학습 보여 주세요'],
        en: ['Can I upload a textbook?', 'Show me the games'],
      },
    },
    {
      id: 'apply',
      strong: ['수업 신청', '수업'],
      keywords: {
        ko: ['수업', '신청', '레슨', '등록', '요금', '가격', '얼마'],
        en: ['lesson', 'class', 'apply', 'price', 'cost', 'tuition'],
      },
      answer: {
        ko: '수업은 [수업 안내]를 먼저 보고 [수업 신청]에서 신청하시면 돼요. 요금은 국가와 기간에 따라 달라서 신청 화면의 안내와 상담으로 확정됩니다 — 어떤 수업을 생각하고 계세요?',
        en: 'Read the lesson guide, then apply on the lesson page. Fees depend on your country and period, and are confirmed on that page and in consultation.',
      },
      links: ['classes', 'apply'],
      followups: {
        ko: ['AI 선생님은 무료인가요?', '고객센터에 물어볼게요'],
        en: ['Is the AI teacher free?', 'I will ask the help center'],
      },
    },
    {
      id: 'academy',
      strong: ['학원', '원장', '가맹'],
      keywords: {
        ko: ['학원', '원장', '가맹', '도입', '학생 관리', '대시보드'],
        en: ['academy', 'owner', 'school', 'franchise', 'dashboard'],
      },
      answer: {
        ko: '원장님은 [학원(원장) 로그인]에서 학원 코드로 들어가 [학원 대시보드]에서 학생·학습 현황을 보시면 됩니다. 학원 도입·계약 문의는 [고객센터]로 남겨 주세요.',
        en: 'Owners sign in with the academy code, then use the academy dashboard for students and learning status. For adoption, leave a message in the help center.',
      },
      links: ['academy', 'academyDashboard', 'support'],
      followups: {
        ko: ['교재는 어떻게 올려요?', '학생증 발급은 어디서 해요?'],
        en: ['How do I upload textbooks?', 'Where do I issue student cards?'],
      },
    },
    {
      id: 'certificate',
      strong: ['학생증', '수료증', '진위'],
      keywords: {
        ko: ['학생증', '수료증', '발급', '진위', 'qr'],
        en: ['student card', 'certificate', 'verify', 'qr'],
      },
      answer: {
        ko: '학생증·수료증은 관리자 화면의 [학생증·시험·수료증]에서 발급하고, 받은 번호나 QR로 진위확인을 할 수 있어요. 확인이 필요한 학생증 번호가 있으신가요?',
        en: 'Student cards and certificates are issued in the admin screen, and the number or QR verifies them. Do you have a number to check?',
      },
      links: ['admin', 'support'],
      followups: {
        ko: ['관리자 화면은 어디예요?', '수료증 템플릿도 바꿀 수 있어요?'],
        en: ['Where is the admin screen?', 'Can I change the certificate template?'],
      },
    },
    {
      id: 'signup',
      strong: ['회원가입', '로그인'],
      keywords: {
        ko: ['가입', '회원가입', '로그인', '계정', '비밀번호'],
        en: ['sign up', 'signup', 'login', 'log in', 'account', 'password'],
      },
      answer: {
        ko: '[회원가입]은 이메일로 1분이면 되고, [로그인]하면 대화 기록과 학습 기록이 저장됩니다. 게임·교재는 로그인 없이도 볼 수 있어요.',
        en: 'Sign up with email in a minute; signing in saves your conversation and learning records. Games and textbooks work without an account too.',
      },
      links: ['register', 'login'],
      followups: {
        ko: ['비밀번호를 잊어버렸어요', 'AI 대화 해볼래요'],
        en: ['I forgot my password', 'Let me try the AI'],
      },
    },
    {
      id: 'support',
      strong: ['고객센터', '문의', '환불'],
      keywords: {
        ko: ['고객센터', '문의', '질문', '환불', '후기', '공지'],
        en: ['help', 'support', 'contact', 'refund', 'review', 'notice'],
      },
      answer: {
        ko: '문의는 [고객센터]에 자주 묻는 질문과 1:1 문의가 있어요. 환불 규정과 공지사항, 후기도 같은 곳에서 확인하실 수 있습니다 — 어떤 점이 궁금하세요?',
        en: 'The help center has FAQs and a 1:1 inquiry, plus refund policy, notices and reviews. What would you like to check?',
      },
      links: ['support', 'notices', 'reviews'],
      followups: {
        ko: ['수업 신청은 어떻게 해요?', '오류가 있어요'],
        en: ['How do I apply for lessons?', 'Something is broken'],
      },
    },
    {
      id: 'trouble',
      strong: ['오류', '버그', '마이크', '먹통'],
      keywords: {
        ko: ['오류', '에러', '버그', '안 돼', '안돼', '소리', '마이크', '먹통', '느려', '안 보'],
        en: ['bug', 'error', 'not working', "doesn't work", 'microphone', 'sound'],
      },
      answer: {
        ko: '불편을 드려 죄송해요. 마이크·소리는 브라우저 마이크 권한을 허용해야 들리고, 그래도 안 되면 화면 오른쪽 아래 🐛 버튼으로 알려 주세요 — 지금 화면 주소와 함께 전달됩니다. 어떤 화면에서 그러셨어요?',
        en: 'Sorry about that. Microphone features need browser permission; if it still fails, tap 🐛 at the bottom right and it sends your page address. Which screen was it?',
      },
      links: ['support', 'guide'],
      followups: {
        ko: ['30초 사용 가이드', '문제가 생긴 화면 알려줄게요'],
        en: ['30-second guide', 'I will tell you the screen'],
      },
    },
    {
      id: 'guide',
      strong: ['가이드', '사용법'],
      keywords: {
        ko: ['가이드', '사용법', '어떻게 하', '설명', '처음'],
        en: ['guide', 'how to use', 'manual', 'tutorial', 'start'],
      },
      answer: {
        ko: '[30초 사용 가이드]에 가입 → 게임 → 교재 순서가 그림으로 정리돼 있어요. 처음이면 게임 학습부터 5분만 해 보시면 감이 잡힙니다.',
        en: 'The 30-second guide shows sign up → games → textbooks with pictures. If you are new, start with five minutes of games.',
      },
      links: ['guide', 'games', 'textbooks'],
      followups: {
        ko: ['게임 학습 보여 주세요', 'AI 대화 해볼래요'],
        en: ['Show me the games', 'Let me try the AI'],
      },
    },
  ],
};

export default AI_HELP_SITE;
