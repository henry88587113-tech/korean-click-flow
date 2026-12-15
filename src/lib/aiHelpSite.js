/**
 * aiHelpSite.js — 말문클릭(korean-click-flow) 💬 AI 안내 도우미 지식
 *
 * 엔진은 `aiHelpWidget.js`. 여기에는 이 사이트의 링크·사실·질문 칩·내장 FAQ 만 둔다.
 *  · 사이트는 HashRouter 라서 내부 화면은 `#/topik-game` 처럼 # 뒤 경로로 보낸다.
 *  · 가격·날짜·전화번호는 적지 않는다. 화면에 있는 안내로 보내는 것이 원칙.
 */
export const AI_HELP_SITE = {
  apiSite: 'malmun',
  name: { ko: '말문클릭', en: 'Malmun Click' },
  links: {
    aiTutor: { ko: '민준 선생님과 대화', en: 'Talk with Minjun', href: '#/ai-tutor' },
    topik: { ko: 'TOPIK 실전 게임', en: 'TOPIK practice game', href: '#/topik-game' },
    escape: { ko: '방탈출', en: 'Escape room', href: '#/escape' },
    games: { ko: '게임 모아보기', en: 'All games', href: '#/games' },
    rankings: { ko: '랭킹', en: 'Rankings', href: '#/rankings' },
    apply: { ko: '수업 신청', en: 'Apply for lessons', href: '#/apply' },
    franchise: { ko: '가맹·도입 신청', en: 'Academy partnership', href: '#/franchise/apply' },
    support: { ko: '고객센터', en: 'Help center', href: '#/support' },
    battlelingo: { ko: '배틀링고 대회', en: 'BattleLingo tournaments', href: 'https://battlelingo.com' },
    premium: { ko: '유료 이용 안내', en: 'Paid plan', href: '#/premium' },
    login: { ko: '로그인·회원가입', en: 'Log in / sign up', href: '#/login' },
    guide: {
      ko: '30초 사용 가이드',
      en: '30-second guide',
      href: 'https://henry88587113-tech.github.io/battlelingo-learn/guide/malmun.html',
    },
  },
  facts: [
    '- 말문클릭은 외국인·대학 한국어 학습자를 위한 한국어 학습 사이트다.',
    '- AI 한국어 선생님 민준과 화상 대화처럼 말할 수 있고, 조사·높임말 실수를 그 자리에서 고쳐 준다.',
    '- 대화 상황을 고른다: 자기소개, 카페 주문, 길 묻기, TOPIK 말하기.',
    '- 추천 문장을 눌러 말해도 되고, 모든 문장에 영어 해석이 함께 나온다.',
    '- 무료 AI 체험은 5회다. 5회를 다 쓰면 유료 안내가 뜬다.',
    '- TOPIK 실전 게임은 실제 시험 유형 10문제를 타이머로 풀고 해설·오답 복습을 한다.',
    '- 방탈출·타이핑·문장 배열·듣기 받아쓰기 등 여러 한국어 게임이 있다.',
    '- 교재 21권과 듣고 따라 말하기 233단계가 있다.',
    '- 수업 신청 화면과 가맹·도입 신청 화면이 따로 있다.',
    '- 로그인하면 대화 기록과 학습 기록이 저장된다.',
    '- 말문클릭 자체에는 대회 참가 메뉴가 없다. 공개 대회(팀 배틀 형식)는 자매 사이트 배틀링고(battlelingo.com)에서 열린다.',
  ].join('\n'),
  introLinks: ['guide'],
  fallbackLinks: ['guide', 'support'],
  chips: [
    { ko: 'TOPIK 실전 어디 있어요?', en: 'Where is the TOPIK game?' },
    { ko: '방탈출 혼자 테스트', en: 'Escape room solo practice' },
    { ko: '민준 선생님 전화', en: 'Talk with Minjun' },
    { ko: '사용 가이드', en: 'Show the guide' },
  ],
  intents: [
    {
      id: 'topik',
      strong: ['topik', '토픽'],
      keywords: {
        ko: ['topik', '토픽', '시험', '실전', '문제', '말하기 시험'],
        en: ['topik', 'exam', 'test', 'practice questions'],
      },
      answer: {
        ko: 'TOPIK 실전은 [TOPIK 실전 게임]에 있어요. 실제 시험 유형 10문제를 타이머로 풀고, 해설과 오답 복습까지 할 수 있습니다.',
        en: 'The TOPIK practice game gives 10 exam-style questions with a timer, explanations and wrong-answer review.',
      },
      links: ['topik', 'guide'],
      followups: {
        ko: ['방탈출 혼자 테스트', '민준 선생님 전화'],
        en: ['Escape room solo practice'],
      },
    },
    {
      id: 'escape',
      strong: ['방탈출'],
      keywords: {
        ko: ['방탈출', '탈출', '미로', '혼자', '연습'],
        en: ['escape', 'escape room', 'solo', 'practice'],
      },
      answer: {
        ko: '방탈출은 [방탈출] 화면에서 혼자서도 해 볼 수 있어요. 문제를 풀며 문을 열고 나가는 방식이라, 배운 문법·어휘를 확인하는 데 좋습니다.',
        en: 'Open Escape room — you can play solo. Solving questions opens doors, a fun way to check grammar and vocabulary.',
      },
      links: ['escape', 'games', 'guide'],
      followups: {
        ko: ['TOPIK 실전 어디 있어요?', '게임 모아보기'],
        en: ['Where is the TOPIK game?'],
      },
    },
    {
      id: 'call',
      strong: ['민준', '전화'],
      keywords: {
        ko: ['민준', '전화', '통화', '대화', '선생님', '아바타', 'ai'],
        en: ['minjun', 'call', 'talk', 'avatar', 'ai', 'speak'],
      },
      answer: {
        ko: '민준 선생님과는 [민준 선생님과 대화] 화면에서 바로 말해 볼 수 있어요. 상황을 고르고 전화를 걸면 선생님이 한국어로 대화하며 조사·높임말을 고쳐 줍니다. 무료 체험은 5회입니다.',
        en: 'Open "Talk with Minjun", pick a situation and call — he speaks Korean and fixes particles and honorifics. 5 free tries.',
      },
      links: ['aiTutor', 'guide'],
      followups: {
        ko: ['무료 체험 몇 회예요?', 'TOPIK 실전 어디 있어요?'],
        en: ['How many free tries?'],
      },
    },
    {
      id: 'trial',
      strong: ['무료', '몇 번', '몇 회', '체험'],
      keywords: {
        ko: ['무료', '체험', '몇 회', '횟수', '제한', '잠금', '유료'],
        en: ['free', 'trial', 'how many', 'limit', 'paid'],
      },
      answer: {
        ko: '무료 AI 체험은 5회예요. 5회를 다 쓰면 유료 안내가 뜨고, [유료 이용 안내]에서 이어 가실 수 있습니다. 로그인하면 대화 기록이 저장됩니다.',
        en: 'Free AI trials: 5. After that a paid notice appears — see the Paid plan page. Logging in keeps your records.',
      },
      links: ['premium', 'aiTutor'],
      followups: {
        ko: ['민준 선생님 전화', '수업 신청은 어떻게 해요?'],
        en: ['Talk with Minjun'],
      },
    },
    {
      id: 'tournament',
      strong: ['대회'],
      keywords: {
        ko: ['대회', '참가', '배틀', '토너먼트', '경쟁'],
        en: ['tournament', 'compete', 'battle'],
      },
      answer: {
        ko: '말문클릭 안에는 대회 참가 메뉴가 없어요. 공개 대회는 자매 사이트 [배틀링고 대회]에서 열리니 그쪽에서 참가하시면 됩니다. 한국어 실력 점검은 [TOPIK 실전 게임]이 가장 좋아요.',
        en: 'There is no tournament menu here. Public tournaments run on the sister site BattleLingo; for Korean practice, the TOPIK game is the best check.',
      },
      links: ['battlelingo', 'topik', 'guide'],
      followups: {
        ko: ['TOPIK 실전 어디 있어요?'],
        en: ['Where is the TOPIK game?'],
      },
    },
    {
      id: 'guide',
      strong: ['가이드', '사용법'],
      keywords: {
        ko: ['가이드', '사용법', '어떻게 하', '설명', '30초', '처음'],
        en: ['guide', 'how to use', 'manual', 'tutorial', 'start'],
      },
      answer: {
        ko: '30초 사용 가이드에 영상과 그림 3단계가 있어요(상황 고르고 전화 → 한국어로 말하기 → TOPIK 실전). 처음이면 이 순서를 따라 해 보세요.',
        en: 'The 30-second guide shows three steps: pick a situation and call → speak Korean → TOPIK practice.',
      },
      links: ['guide', 'aiTutor', 'topik'],
      followups: {
        ko: ['민준 선생님 전화', 'TOPIK 실전 어디 있어요?'],
        en: ['Talk with Minjun'],
      },
    },
    {
      id: 'class',
      strong: ['수업 신청', '수업'],
      keywords: {
        ko: ['수업', '수업 신청', '신청', '레슨', '등록', '선생님 수업'],
        en: ['lesson', 'class', 'apply', 'enroll', 'teacher'],
      },
      answer: {
        ko: '수업 신청은 [수업 신청] 화면에서 하시면 돼요. 원하는 시간과 과정을 고르면 담당 선생님이 확인해 드립니다.',
        en: 'Use Apply for lessons, choose a time and course, and a teacher will confirm.',
      },
      links: ['apply', 'support'],
      followups: {
        ko: ['TOPIK 실전 어디 있어요?', '가맹·도입 신청'],
        en: ['Where is the TOPIK game?'],
      },
    },
    {
      id: 'franchise',
      strong: ['가맹', '도입'],
      keywords: {
        ko: ['가맹', '가맹점', '도입', '학원', '기관', '학교', '제휴'],
        en: ['franchise', 'partnership', 'academy', 'school', 'institution'],
      },
      answer: {
        ko: '학원·기관에서 쓰시려면 [가맹·도입 신청]으로 들어와 주세요. 기관 이름과 연락처를 남기면 담당자가 확인해 드립니다.',
        en: 'For schools and academies, use the academy partnership form — leave your organization and contact.',
      },
      links: ['franchise', 'support'],
      followups: {
        ko: ['수업 신청은 어떻게 해요?', '사용 가이드'],
        en: ['Show the guide'],
      },
    },
    {
      id: 'textbook',
      strong: ['교재', '듣기'],
      keywords: {
        ko: ['교재', '책', '듣기', '따라 말하기', '해석'],
        en: ['textbook', 'book', 'listening', 'repeat', 'translation'],
      },
      answer: {
        ko: '교재 21권과 듣고 따라 말하기 233단계가 있어요. 모든 문장에 영어 해석이 함께 나와서 뜻을 확인하며 따라 말할 수 있습니다.',
        en: '21 textbooks and 233 listen-and-repeat steps, with an English translation on every sentence.',
      },
      links: ['games', 'guide'],
      followups: {
        ko: ['민준 선생님 전화'],
        en: ['Talk with Minjun'],
      },
    },
    {
      id: 'signup',
      strong: ['회원가입', '로그인'],
      keywords: {
        ko: ['가입', '회원가입', '로그인', '계정', '비밀번호', '기록'],
        en: ['sign up', 'signup', 'login', 'log in', 'account', 'password'],
      },
      answer: {
        ko: '이메일로 가입하시면 대화 기록과 학습 기록이 저장됩니다. [로그인·회원가입]에서 하실 수 있어요.',
        en: 'Sign up with email to keep your conversation and study records — use Log in / sign up.',
      },
      links: ['login', 'support'],
      followups: {
        ko: ['민준 선생님 전화'],
        en: ['Talk with Minjun'],
      },
    },
    {
      id: 'trouble',
      strong: ['오류', '버그'],
      keywords: {
        ko: ['오류', '에러', '버그', '안 돼', '안돼', '소리', '마이크', '먹통', '안 들려'],
        en: ['bug', 'error', 'not working', "doesn't work", 'microphone', 'sound'],
      },
      answer: {
        ko: '불편을 드려 죄송해요. 소리·마이크는 브라우저 권한을 허용해야 들립니다. 그래도 안 되면 화면 오른쪽 아래 🐛 버튼으로 알려 주시면 현재 화면 주소와 함께 개발팀에 전달됩니다.',
        en: 'Sorry! Allow microphone permission in your browser. If it still fails, tap 🐛 at the bottom right — your page address goes to the team.',
      },
      links: ['support', 'guide'],
      followups: {
        ko: ['고객센터', '사용 가이드'],
        en: ['Help center'],
      },
    },
    {
      id: 'contact',
      strong: ['문의', '고객센터'],
      keywords: {
        ko: ['문의', '연락', '상담', '고객센터', '사람'],
        en: ['contact', 'inquiry', 'support', 'help', 'human'],
      },
      answer: {
        ko: '문의는 [고객센터]를 먼저 봐 주세요. 그래도 해결이 안 되면 화면 오른쪽 아래 🐛 버튼에 연락처를 남겨 주시면 담당자가 확인합니다.',
        en: 'Start with the Help center. Still stuck? Leave your contact in the 🐛 report and the team will follow up.',
      },
      links: ['support', 'franchise'],
      followups: {
        ko: ['사용 가이드'],
        en: ['Show the guide'],
      },
    },
  ],
};

export default AI_HELP_SITE;
