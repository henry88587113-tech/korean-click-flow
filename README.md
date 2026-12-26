# 말문클릭 (Korean Click Flow) — GitHub Pages + 전용 Firebase

성헌님이 Google Drive로 주신 **말문클릭 원본 소스 전체**(`Base44` 앱)를 디자인·기능·메뉴·게임·교재 구조
그대로 **React/Vite + HashRouter 정적 앱**으로 옮기고, **말문클릭 전용 Firebase 프로젝트**를 새로 만들어
로그인·랭킹·학습기록·교재/모의고사/공지/관리자 CRUD가 실제 서버(Firestore)에 저장·조회되도록 연결했습니다.

- 라이브: **https://henry88587113-tech.github.io/korean-click-flow/**
- 저장소: https://github.com/henry88587113-tech/korean-click-flow (`main` 소스 · `gh-pages` 배포본)

## 1. Firebase (말문클릭 전용, 무료 Spark · 카드 미연결)

| 항목 | 값 |
| --- | --- |
| 프로젝트 | `korean-click-flow` (계정 henry88587113@gmail.com) |
| 콘솔 | https://console.firebase.google.com/project/korean-click-flow |
| 요금제 | **Spark / No-cost ($0/month)**, 결제 카드 없음 |
| Firestore | Standard, 위치 **asia-northeast3 (서울)** |
| Auth | 이메일/비밀번호 + Google (승인 도메인: `henry88587113-tech.github.io`, `localhost`) |
| 웹 앱 | `malmunclick-web` (`src/lib/firebase.js` 에 설정 포함, `VITE_FIREBASE_*` 로 덮어쓰기 가능) |

기존 `battlelingo`, `playon-academy`, `k-chef-world-live`, `malmoonclick-battle` 프로젝트는 건드리지 않았습니다.

### 관리자 계정 (CRUD·시드용)
- 이메일 `<관리자 이메일>` / 비밀번호 `<관리자 비밀번호>` (환경변수 `MALMUNCLICK_ADMIN_EMAIL`·`MALMUNCLICK_ADMIN_PASSWORD` 또는 Firebase 콘솔에서 확인)
- 관리자 권한은 ① 이메일 목록(`src/lib/firebase.js` 의 `ADMIN_EMAILS`, `firebase/firestore.rules` 의 `admin()`)으로 판정합니다.
  성헌님 본인 계정 `<관리자 이메일>` 도 관리자로 들어가 있습니다.
- 비밀번호는 Firebase 콘솔 → Authentication → Users 에서 바로 바꿀 수 있습니다.

### 보안 규칙
`firebase/firestore.rules` (콘솔 Rules 탭에 붙여 배포, 현재 배포 완료)
- 읽기: 학습 콘텐츠·랭킹·교재 반응까지 공개 (개인정보 저장 없음)
- 쓰기: 콘텐츠(교재·시험·문제·공지·TV·듣기교재·요금제·FAQ·공지알림) = 관리자만,
  학습기록·후기·문의 = 로그인 사용자(본인 기록만 수정/삭제), 비회원 체험 세션·문의 = 누구나 생성
- 그 밖의 경로는 전부 거부

## 2. Base44 → Firebase 이식 방식

원본은 Base44 SDK(엔티티 DB + 서버 함수 157개)에 의존했습니다. 같은 화면 코드를 그대로 두고 아래 표면만 교체했습니다.

| 원본 | 이식본 |
| --- | --- |
| `base44.entities.<Name>.*` | Firestore 컬렉션 (`src/api/db.js`, snake_case 복수형) |
| `base44.functions.invoke(name, payload)` | 브라우저에서 실행되는 로컬 구현 (`src/api/functions.js`) |
| `base44.auth.*` | Firebase Auth (`src/api/auth.js`) |
| `base44.integrations.Core.UploadFile` | 파일 → data URL (700KB 제한) |
| `base44.analytics.track` | no-op |
| `BrowserRouter` | `HashRouter` + `base: './'` |
| Base44 OTP 가입 | Firebase 가입(코드 없이 즉시 세션) |

> Firebase **Spark 무료**에서는 Cloud Functions를 배포할 수 없어, 서버 함수(출제·채점·집계)는
> 브라우저에서 실행되며 **정답은 `question_code` 로만 조회**합니다(출제 응답에 정답 미포함).
> 나중에 Blaze로 올리면 `src/api/functions.js` 의 핸들러를 Cloud Functions 로 옮기면 됩니다.

### 게임 문제 뱅크
`src/api/content/banks.json` (생성기: `scripts/gen_banks.py`)
- 문장 뱅크(초급·중급·고급 각 15문장) → 타이핑·받아쓰기·듣기·빈칸·문장나열·틀린문장
- 티키타카 대화 36개, 동사 타이핑 36개, 단어 매칭 24세트(5쌍), 낱말 퍼즐 36단어, 문장 변신 20세트
- 이미지 단어 찾기/장면 문장/V6 4지선다: **원본 소스의 이미지 세트 데이터**(`src/data/_v5ab_plan_*.json`, `imageWordV5SceneFacts.json`)를 그대로 사용
- 모의고사 1회 20문항

### 학습 콘텐츠 시드 (Firestore)
`scripts/seed_firestore.mjs` — 교재 4종, 듣기따라하기 교재 2종(20스텝), 공지 5건, TV 영상 5건, 모의고사+문제 20문항, 요금제 2종, 관리자 프로필.
정적 자료: `scripts/gen_static_assets.py` → `public/exams/mock-1.pdf`(문제지 2쪽), `public/textbooks/*.html`(웹진 4종), `public/covers/*.png`.

## 3. 성헌님 필수 규칙 반영

- **PWA 설치**: `public/installux.js`(k-mart 공용 모듈) + `manifest.json`(192/512/maskable) + `sw.js`.
  헤더·모바일 메뉴에 `앱 다운로드` 버튼 → 네이티브 설치창(beforeinstallprompt) → 거절/미지원 브라우저에서는
  카톡·네이버·인스타·iOS·삼성인터넷·PC 별 3단계 안내 모달이 뜹니다(무반응 없음). 라이브에서 네이티브 설치창까지 확인.
- **자동번역 방지**: `<meta name="google" content="notranslate">`, `<html lang="ko">`, `<body translate="no">`.

## 3-1. 2026-12 신규 기능 (AI 아바타 대화 · 미로 방탈출)

### `/ai-tutor` — AI 한국어 아바타 대화
- 사람 선생님 아바타(`src/components/ai-tutor/KoreanTutorAvatar.jsx`, SVG · 입 모양/눈 깜빡임/호흡/3D 틸트)와 대화한다.
- 음성: 브라우저 Web Speech API 만 사용 — TTS `ko-KR`, STT `ko-KR`(`src/lib/koreanSpeech.js`). 외부 유료 API 호출 0회.
  음성이 없는 환경에서도 가상 발화 타임라인으로 입 모양·자막이 끊기지 않는다. 핸즈프리 통화 모드 지원.
- 대화 엔진: **실시간 Gemini(gemini-3.5-flash-lite)** + 내장 `src/lib/koreanTutorEngine.js`
  - `src/lib/geminiTutor.js` — Firestore `app_settings/gemini_tutor`(말문클릭 전용 프로젝트)에서만 모델·키를 읽어 호출합니다.
    키는 소스·번들·커밋에 넣지 않고, 설정을 올릴 때는 `GEMINI_FREE_LIVE_KEY` 환경변수로만 읽습니다(`scripts/upload_gemini_config.mjs`).
  - 최근 8턴 대화 + 학습자 발화를 보내 한국 사람처럼 받아치기(꼬리 질문) · 조사/존댓말/맞춤법 교정 · 영어 해석 · 추천 답변을 JSON 스키마로 받습니다.
  - 일반 유저는 **브라우저(1인)당 5회**까지 Gemini 를 쓴다(`남은 무료 AI 체험 N/5` 배지, localStorage 카운터).
  - **5회를 다 쓰면 입력·음성 통화를 잠그고** “무료 AI 테스트 5회를 모두 사용했습니다 → 유료 플랜 이용이 필요합니다”
    안내 카드·모달(`p7.aiTutor.trial.*`, 10개 언어)을 띄운다. 버튼: **유료 플랜 안내(`/premium`) · 문의하기(`/support`)**.
    성헌님 지시(2026-12-13): “지금은 사이트 대화 테스트 말고 사용 더 하면 요금 내야 한다고 해”.
  - 402/429/시간초과/네트워크 오류처럼 **서비스 장애 때만** 내장 엔진이 대신 답해 대화가 끊기지 않게 한다.
  - 내장 엔진: 6가지 시나리오(자기소개·카페 주문·길 묻기·TOPIK 말하기·일상·자유 대화),
    받침 규칙으로 조사(은/는·이/가·을/를·와/과·(으)로) 교정, 반말→존댓말, 자주 틀리는 철자·띄어쓰기 교정, 영어 해석 병기.
  - 외부 실시간 엔진 연결 지점은 `externalEngineAdapter()` 한 곳으로 모아 두었습니다.

### `/escape` — 한국어 미로 방탈출
- 문제 은행 `src/data/koreanEscapeQuestions.js` + `koreanEscapeQuestionsExtra.js`: **466문항**(어휘 96 · 문법 86 · 조사 60 · 맞춤법 77 · 생활 한국어 71 · TOPIK 76),
  난이도 초급/중급/고급. `src/lib/escapeQuiz.js` 가 코스 난이도로 거르고 **Fisher-Yates 셔플** 후 한 판에 중복 없이 출제하며,
  최근 60문항을 브라우저에 기억해 다시 도전해도 같은 문제가 먼저 나오지 않는다.
- 미로 `src/lib/escapeMaze.js`: 시드 고정 재귀 백트래커 + 순환로, 필수 길목에 잠긴 문 배치. 코스 입문 9×9/3문 · 초급 11×11/5문 · 중급 13×13/7문(손전등) · TOPIK 15×15/9문(손전등).
- 플레이: 혼자 · 1:1 · 다인원(최대 30명). HUD 는 캔버스 바깥, 모바일은 십자 버튼 + 스와이프.
- 방 저장소 `src/lib/escapeRooms.js` → Firestore `escape_rooms` 문서 1개에 참가자·진행도 배열(읽기/쓰기 최소화).
  방 권한이 막히면 같은 브라우저 탭끼리 도는 로컬 모드로 자동 전환하고 화면에 그 사실을 알린다.
  **`firebase/firestore.rules` 의 `guestCols()` 에 `escape_rooms` 를 추가해 배포했다**(2026-12-13, 콘솔 게시 완료).
- 초대 링크 `#/escape?room=CODE` 로 들어오면 자동 입장한다.

### `/battle` · `/battle/s/:code` · `/battle/j/:code` — 실시간 대결방 · 16:9 멀티 핸드폰 중계화면
- 2026-12-18 성헌님 요청([#37941]) — 영고 이식판(speak-young-go)에서 검증한 수업 대결방을 말문클릭에 그대로 옮겼다.
- `#/battle` (`src/pages/battle/BattleLobby.jsx`): 난이도 **초급·중급·고급·TOPIK** × 문제 수 **5·10·15·20** → **[방 만들기]** → 6자리 코드·학생 입장 링크·QR·16:9 중계화면 링크. 방장은 [대결 시작] [게임 끝내기] [방 닫기]를 누르고 참가자·점수를 실시간으로 본다. 상단 메뉴(학습)와 게임 목록(`#/games`) 카드로도 들어온다.
- `#/battle/s/:code` (`BattleStage.jsx`): 딥네이비+골드 16:9 무대(1280×720 / 1920×1080 세로 스크롤 0). 왼쪽 위 큰 문제+보기 4칸+정답·해설(지문 포함), 왼쪽 아래 상위 4명 미니 핸드폰 4대, 오른쪽 순위표(클릭 시 그 선수 강조), 종료 시 CHAMPION 시상대 + canvas-confetti 폭죽 + WebAudio 팡파레. 중계화면에서는 `.po-broadcast-live` 로 AI 도우미·신고·상담 버튼을 숨긴다.
- `#/battle/j/:code` (`BattleJoin.jsx`): 로그인 없이 이름 + **국적 국기**를 고르고 입장 → 대기실 → 실시간 풀이. 답을 고르면 `q_index`·`last_choice`·`last_correct` 를 한 번의 쓰기로 남겨 미니 폰이 그 학생의 보기를 그대로 비춘다.
- 문제 `src/lib/battleQuestions.js`: 방탈출 은행(초급 190·중급 165·고급 111)과 TOPIK I·II 4지선다 59문항에서 같은 난이도만 뽑는다. 보기 4개·정답 1개, 공백/대소문자 중복 보기 정리, `qa-gate` 를 통과한 문항만 쓴다.
- 저장소 `src/lib/battleRoom.js`: 방 하나 = Firestore `escape_rooms/battle_{코드}` 문서 1건(방탈출과 같은 공개 규칙 — `guestCols()` 에 이미 포함, 문서 ID 접두사로 충돌 없음). 참가자는 pid 키 map 에 자기 칸만 merge 쓰기, 1.2초 폴링, 3시간 지난 방은 새 방을 만들 때 정리.
- **국적 국기** `src/lib/battleFlags.js` + `src/components/battle/FlagName.jsx` ([#38135], 말문클릭만): 입장 화면에서 국기를 고르면 `players[pid].flag` 에 저장되고, 로비 목록·중계화면 순위표·미니 핸드폰·상단 LIVE 티커·CHAMPION 시상대가 이름 앞에 국기를 보여 준다. 기본값은 사이트 언어(ko→🇰🇷 en→🇺🇸 ja→🇯🇵 vi→🇻🇳 id→🇮🇩 es→🇪🇸 th→🇹🇭 hi→🇮🇳 my→🇲🇲 ar→🇸🇦). 국기 글자는 자체 호스팅 `TwemojiCountryFlags.woff2`(78KB, 국기 글자 전용 unicode-range)로 그려 윈도우 크롬에서도 국기로 보인다.
- 문구 `src/i18n/battle-translations.js` — 10개 언어. `public/sw.js` 캐시 `malmunclick-v1.1.16`.

### 메인·메뉴 연결
- `Home` 상단(히어로 바로 아래)에 `HomeAiEscapeSection` 전면 배치, 상단 메뉴에 **AI 학습(NEW)** 그룹 추가.
- i18n: `src/i18n/p6-ai-escape-translations.js` (10개 언어) → `p6.*` 키로 병합.
- `notranslate` 유지: `index.html` 의 `<meta name="google" content="notranslate">`, `<body translate="no">` 그대로.

## 3-2. 2026-12-13 신규 기능 (숙제 분석 · 성장 그래프 · 교재 이력 추적)

### 📝 숙제(학습 과제) 분석 + 미완료 알림
- 관리자 `#/admin?section=homework` (**숙제 분석·미완료 관리**)
  - 숙제 만들기: 게임(난이도·최소 점수) / 미로 방탈출(코스) / 교재(완료 기준 %) · 마감일 · 전체/선택 학생.
  - 숙제별 완료율·학생별 상태, **숙제 미완료 학생 현황** 패널에서 미완료 게임·기한 지남 표시, 학생/일괄 **독촉 알림 발송**.
- 완료 판정은 **숙제를 낸 시각 이후의 실제 학습 기록**만 인정한다(가짜 완료 금지).
  - 게임: `game_sessions` 완료 세션(`game_types`·난이도 일치, 최소 점수)
  - 방탈출: `escape_play_logs`(로그인 사용자가 탈출하면 자동 기록)
  - 교재: `textbook_learning_progress`(완료/페이지 %)
- 학생 알림 벨: 미완료 숙제가 `type: homework` 알림으로 항상 최신 상태로 표시되며, **누르면 바로 해당 게임/교재로 이동**한다.
  (별도 크론 없이 계산, 읽음 상태만 `notification_reads` 에 저장)

### 📈 학습 효과 상승 그래프
- 관리자 `#/admin?section=growth` — 기존 V2 성장 계산(`base44/shared/learningGrowth.ts`)을 브라우저 로컬 함수에서 실제 집계하도록 구현.
- **회차별 학습 효과 상승 추이**(1회차→10회차+) + 주차별 평균 성장 + 학습 횟수 구간별 변화 + 학생별 성장표/개인 리포트(시계열).
- 데이터 원본은 `game_sessions`의 완료 세션. 점수%·정답률이 저장되지 않던 `saveGameResult`를 공통 모듈(`buildGameSessionPayload`)로 고쳐
  새 기록부터 성장 분석이 정상 동작한다.

### 📚 교재 공부 이력 추적 (웹진·디지털·듣기)
- `textbook_study_sessions` / `textbook_learning_progress` — 학습 세션(30초 heartbeat, 상한 90초) · 열람 횟수 · 누적 활성시간 · 완료.
- **읽은 페이지 자동 기록**: 같은 출처 뷰어(`public/textbooks/*.html`의 `.page` 섹션)를 IntersectionObserver로 관찰해 실제 보인 페이지를 기록.
  외부(Heyzine 등 다른 도메인) 뷰어는 페이지를 알 수 없어 '페이지 자동 기록 미지원'으로 표시하고 시간·완료만 기록한다.
- **로컬 폴백**: 페이지/시간 기록은 localStorage에 먼저 남기고 서버 저장 성공 시 동기화 표시. 서버가 막혀도 학습 기록이 사라지지 않는다.
- 학생: 마이페이지 **내 교재** 탭에 공부한 교재·완료 교재·누적 학습시간·읽은 페이지 요약 + 교재별 페이지 진도.
- 관리자: **교재 관리 → 학생 학습 이력** 탭에 학생별 요약(완료율·열람·시간·읽은 페이지)과 상세(교재별 페이지 진도·듣기 학습 요약).

## 3-3. 2026-12-13 신규 기능 (가맹점 프랜차이즈 — 본사·가맹점·가맹 신청)

말문클릭을 **한국어 교육 프랜차이즈**로 운영하기 위한 3계층 시스템. (플레이온 `younggo-academy` 의 구조를 참고해 말문클릭 Firebase 위에 독립 구현)

| 화면 | 주소 | 내용 |
| --- | --- | --- |
| 가맹 신청(공개) | `#/franchise/apply` (별칭 `#/academy/apply`) | 학원·센터명, 원장 성함, 연락처, 지역(국내/해외), 학생 수, 도입 희망일 접수 → 본사 목록에 즉시 표시 |
| 가맹점 로그인 | `#/academy` | 가맹점 코드(예 `KMC-001`) 로그인. 전용 링크 `#/academy/join/KMC-001` |
| 가맹점 대시보드 | `#/academy/dashboard` (별칭 `#/branch/dashboard`) | 원장 5대 고충: ①외국인 학생 명단 ②출석 ③게임 숙제·미완료 안내 ④성장 그래프 ⑤카톡 상담 문구 + AI 하늘 미션·방탈출 배정 |
| 본사(HQ) | `#/hq` (별칭 `#/admin/hq`) | 가맹 승인·코드 발급·전용 링크, 가맹점 조건/상태, 가맹비·로열티 정산, 본사 공지 |

- **본사 접속**: 접속 번호 `88587113`(SHA-256 해시만 비교, `src/lib/franchise/hqAuth.js`) 또는 관리자 계정(henry88587113@gmail.com) 로그인. PIN 세션은 브라우저에 12시간.
- **승인 처리**: 승인하면 `KMC-000` 형식 코드와 전용 링크가 발급되고, 이번 달 관리비+로열티 청구서가 자동 생성된다.
- **데이터**: `academy_applications`, `academy_profiles`(가맹점), `academy_students`, `academy_attendances`, `academy_homeworks`, `academy_homework_results`, `academy_learning_records`, `academy_invoices`, `hq_notices`, `academy_consult_logs`, `academy_ai_missions`, `academy_reminders`.
- **저장(이중화)**: `src/lib/franchise/store.js` 가 Firestore 와 localStorage 를 합쳐 읽고, 서버 쓰기가 거부되면 이 브라우저에 남긴다. 화면 상단에 `서버에 저장 중 / 서버 + 이 브라우저 자료 N건` 으로 표시.
- **샘플 데이터**: 첫 진입 시 이 브라우저에만 샘플 가맹점 3곳(한빛 한국어학원 KMC-001 · 안산 다문화 KMC-002 · Hanoi Korean Center KMC-003)과 학생·출석·숙제·8주 학습기록·정산이 들어간다. 본사 → 가맹점 관리 → **샘플 자료 지우기**로 삭제.
- **Firestore 규칙 게시 필요**: 로그인하지 않은 원장님의 가맹 신청서가 서버에 저장되도록 `firebase/firestore.rules` 에 `applyCols() = ['academy_applications']` (만들기만 허용) 를 추가했다. **콘솔 Rules 탭에 게시해야 적용**되며, 게시 전에는 신청서가 신청한 브라우저에만 남는다.

검증(2026-12-13, 라이브 `henry88587113-tech.github.io/korean-click-flow`):

| 항목 | 결과 |
| --- | --- |
| 본사 PIN `88587113` | 입력 즉시 본사 대시보드 진입 (틀린 번호는 거부) |
| 가맹 신청 → 본사 노출 | 신청 직후 `가맹 신청` 탭에 표시 (로그인 상태에서는 Firestore 에도 저장됨) |
| 가맹 승인 | 코드 `KMC-004` 자동 발급 · 전용 링크(`#/academy/join/KMC-004`) 생성 · 이번 달 청구서 121,000원 자동 생성 |
| 가맹점 코드 로그인 | `KMC-001` 입력 → 원장 대시보드(재원생 12명 · 출석률 84.5% · 숙제 63% · 이번 주 74.2점) |
| 원장 화면 7탭 | 홈·학생·출석·숙제·성장·상담·AI·방탈출 전부 렌더, 콘솔 에러 없음 |
| 숙제 상세 | 완료 7/12 · 미완료 5명 명단·완료 표시 토글·미완료 문구 복사 |
| 상담 문구 | 학생 선택 → 출석률·미완료 숙제·성장폭이 들어간 한국어/English 문구 생성 |
| 정산 | 10·11월 정산 완료, 12월 미수 426,000원 표시, 입금 확인 토글 |
| 시험 데이터 정리 | 검증용 신청·가맹점·청구서는 화면의 삭제 버튼으로 제거해 Firestore 0건 확인 |

## 3-4. 2026-12-14 신규 — 틱톡·쇼츠 챌린지 페이지 (`/challenge/`)

한국어 티키타카를 **틱톡·릴스·쇼츠 유입 도구**로 쓰기 위한 세로 9:16 단독 페이지. 빌드 없이 열리는 정적 HTML 한 장(`public/challenge/index.html`, 75KB)이며, 같은 파일이 피클 미니앱 `한국어 티키타카 배틀`(`a3704ae3-…`, `miniapps/korean-tikitaka/index.html`)의 본체다.

| 항목 | 내용 |
| --- | --- |
| 주소 | https://henry88587113-tech.github.io/korean-click-flow/challenge/ |
| 모드 | 초급(카페·9초) / 중급(길찾기·7.5초) / 고급(비즈니스·6.5초) · 각 6턴 |
| 언어 | 상단 **KR/EN** 전환 — 제목·버튼·등급·팁·보기(영문+한글 병기)·해시태그까지 전환 |
| 긴장감 | 턴 카운트다운 바(초읽기 3·2·1 포함) · 콤보 · 리액션 배지(`🔥 N연속!`·`😱 아깝다!`·`⏰ 시간 초과!`) · 사운드(🔊 토글) |
| 결과 | 챌린지 등급 카드(서울 토박이 👑 / 눈치 100단 🔥 / 한국어 고수 😎 / 한국어 새싹 🌱 / 첫 만남 🐣) · 6/6은 `완벽` 스탬프 |
| 공유 | ① 결과 카드 PNG(1080×1920, Canvas 생성) 저장·공유 ② `navigator.share` 공유 시트 ③ 링크+해시태그 복사 |
| 퍼널 | 결과 화면에 **배틀링고**(battlelingo.com) · **말문클릭** 바로가기 버튼 |
| 미니앱 차이 | 외부 요청 0건. 공유는 `<a download>`(공유 시트), 복사는 `execCommand` → 안 되면 전체 선택된 텍스트 모달 |

검증(2026-12-14, 라이브 URL · Chromium 실제 클릭):

| 항목 | 결과 |
| --- | --- |
| 한/영 전환 | 로비·플레이·결과 전부 전환, 영어 모드는 보기에 영문+한글 병기, 플레이 도중 전환도 즉시 반영 |
| 초급 1판 완주 | 6/6 → `서울 토박이 👑` · 정확도 100% · 최대 콤보 6 · `완벽` 스탬프 · 점수 331~332점 |
| 오답/시간 초과 | 오답 2 + 타임아웃 1 + 정답 3 → `한국어 새싹 🌱` · 33% · 콤보 2, 콘솔 에러 0 |
| 결과 카드 PNG | `tikitaka-challenge.png` 1080×1920 저장(공유 시트/다운로드) |
| 공유·복사 | `navigator.share` 없으면 복사 fallback, 복사 토스트 확인 |
| 퍼널 링크 | `https://battlelingo.com/` · `https://henry88587113-tech.github.io/korean-click-flow/` |
| 콘솔 | 에러 0건 |
| 화면 | 412×915(폰)에서 스크롤 없음 · 360×640 스크롤 없음 · 데스크톱은 9:16 폰 프레임(434×771) |

## 4. 빌드·배포

```bash
cd work/korean-click-flow
npm install                 # 최초 1회
npm run build               # → dist/ (index.html 복사 → 404.html, .nojekyll 생성)
```
- 이 환경은 메모리가 좁아 `NODE_OPTIONS="--max-old-space-size=900 --max-semi-space-size=2"` 로 빌드합니다(package.json 에 포함). 데이터 세그먼트 한도(2GB) 때문에 힙을 크게 잡으면 오히려 OOM 이 난다.
- 배포: `dist/` 를 `gh-pages` 브랜치로 force push (아래 스크립트 참고)

```bash
rm -rf .ghp && mkdir .ghp && cp -a dist/. .ghp/ && cd .ghp
git init -q && git checkout -q -b gh-pages && git add -A
git -c user.email="henry88587113@gmail.com" -c user.name="henry88587113-tech" commit -q -m deploy
git push -f https://github.com/henry88587113-tech/korean-click-flow.git gh-pages
```

## 5-0. 검증 기록 (2026-12-14) — 방탈출 문제 보강·실플레이·앱 설치(PWA)

| 항목 | 결과 |
| --- | --- |
| 방탈출 문제 은행 | **466문항**(초급 190 · 중급 165 · 고급 111) — 정답 1개·보기 4개·중복 없음 자동 검사 통과 |
| 코스별 난이도 필터 | 입문=초급, 초급=초급·중급, 중급=중급·고급, TOPIK=중급·고급 — 실제 플레이 12판 범위 밖 출제 0건 |
| 실플레이(Chromium, 실제 키 입력) | 입문 3판·초급·중급·TOPIK 각 1판 → 전부 문 열고 탈출 (3·5·7·9문), 콘솔 에러 0 |
| 랜덤 출제 | 입문 3판의 문제가 모두 달랐고, 한 판 안 중복 0 |
| 오답 처리 | 감점 25점(300→275), “🔒 문이 잠겼어요” 5초 잠금 안내 확인 |
| 일반 게임 뱅크 | 문장 27/레벨 · 퍼즐 24 · 티키타카 24 · 문장순서 22 · 동사 24 · 단어매칭 16/18 · 문장변신 18 · 단어폭주 110 |
| 앱 설치(PWA) | manifest·아이콘 192/512/maskable 실제 크기 일치, SW 등록·제어, 오프라인 캐시 표시, [앱 다운로드] 버튼(데스크톱 헤더·모바일 메뉴) → 설치 안내 정상 |
| 라이브 배포 | `henry88587113-tech.github.io/korean-click-flow` 에서 “랜덤 문제 466개” 표시·입문 1판 탈출 확인 |

자세한 기록: `qa/escape-playtest-2026-12-14.md`, 화면 캡처 `qa/escape-*.png` · `qa/pwa-*.png` · `qa/live-*.png`.

## 5-0-1. 검증 기록 (2026-12-14) — 크로스테스트(뮤즈 AI) 지적사항 7건 수정

| 항목 | 원인 | 수정 |
| --- | --- | --- |
| 문장 나열 초급 1~6번 뜻 불일치 | `buildSentenceOrderQuestions`가 `orderParts[i]`(조각)와 `sentences[i]`(뜻)를 **인덱스로** 짝지어, 8번부터 서로 다른 문장이 붙음 | `gen_banks.py`가 조각·정답·영어 뜻을 한 묶음(`{parts, answer, meaning}`)으로 생성(문장 뱅크와 자동 대조, 없으면 생성 중단). 조각이 우연히 정답 순서면 다시 섞음 |
| 회원 전용 모달 닫기 불가 | `GameStartPage`의 `GUEST_NOT_ALLOWED` 안내가 닫기·Esc·바깥클릭 없는 인라인 div | `components/auth/GuestGameBlockedDialog.jsx`로 분리 — ×·Esc·바깥 클릭 모두 닫힘 |
| 무료 체험/회원 전용 표기 불일치 | 시작 화면 배너가 게임 종류와 무관하게 "무료 체험"을 표시 | `MembershipBanner`에 `guestAllowed` 추가 — 회원 전용 게임은 "회원 전용 게임"으로 안내, 체험 횟수 배지 숨김 |
| "체험 끝났어요" + "남은 5회" 동시 표시 | 배너 설명이 항상 `trialEndedDesc` | 남은 횟수에 따라 `trialActiveDesc`(10개 언어 신규 키)/`trialEndedDesc` 분기, 제목에 남은 횟수 표시 |
| 방탈출 디버그 숫자 | 잠금 카운트다운이 `now(performance.now()) - cooldownUntil(Date.now())` 로 계산돼 `1797205953` 같은 원시 숫자가 문 위에 찍힘 | `Date.now()` 기준으로 계산, 숫자만 찍지 않고 `N초` 로즈 배지로 표시 |
| 열린 문에 자물쇠 잔존 | 캔버스가 `openedDoors`를 배열로 받는데 `.has()`만 확인해 열림 판정이 항상 false | Set/배열/맵 모두 처리 → 열린 문은 초록 체크 표시 |
| 코스 카드 무반응 | 아래 "코스 안내" 카드가 클릭 불가 div | 버튼으로 바꿔 선택 + 설정 화면으로 스크롤(`courseRequest` prop) |
| AI 아바타 음성 표기 모순 | `ttsSupported()`(브라우저 내장 음성)만 보고 표기 — 성우 MP3가 있어도 "음성 읽기 미지원" | `speechOutputSupported()` 추가(성우 MP3 `<audio>` 포함) |
| 입력 안내 문구 잘림 | 긴 placeholder | 짧은 문구 + `placeholder:text-[12px]`, 팁 문구 중복 제거 |
| 오타 | `청해력을 기립습니다` | `기릅니다` |
| 빈칸 복수 정답 | `무엇을 할 계획이에요?` 보기에 `예정이에요`(같은 뜻), `드려요` 보기에 `줘요` | 보기를 문법상 틀린 것/다른 뜻으로 교체(`무엇을/누구를/어디를/언제를` 등) |
| 앱 다운로드 버튼 | 모바일 헤더에서 숨김(`hidden md:block`), 토스트 뷰포트가 상단 헤더 클릭을 가로챔 | 모바일 헤더에도 노출(아이콘), 토스트 뷰포트 `pointer-events-none` |
| "이미 설치되어 있어요" 오판 | `display-mode: fullscreen`(브라우저 전체화면)까지 설치로 판정 | standalone/minimal-ui/`navigator.standalone`만 인정 |

검증(`qa/verify-1214/`, Playwright · 로컬 dist + 라이브): 문장 나열 초·중·고급 각 10문항 뜻·조각 일치 + 정답 판정 30/30, 회원 전용 모달 ×·Esc·바깥클릭 닫힘, 체험 5회/0회 배너 일치, 방탈출 코스 카드·잠금 배지(`3초`)·열린 문 체크, AI 아바타 음성 표기, 앱 다운로드 상단 노출·설치 안내, 콘솔 에러 0건, 라이브 재확인 ALL PASS.

## 5-1. 검증 기록 (2026-12-13, 이번 3개 기능)

| 항목 | 결과 |
| --- | --- |
| 숙제 만들기(게임/교재) | 관리자 화면에서 생성 → 학생 알림 벨 즉시 표시 |
| 숙제 알림 클릭 | 설명 모달 없이 **해당 게임(`#/games/fill-blank/beginner`)으로 바로 이동** |
| 숙제 완료 자동 판정 | 숙제 낸 뒤 빈칸 채우기 1판 완료 → 관리자 화면 **완료 1/1 · 100%**, 미완료 0명 |
| 미완료 숙제(교재) | 미완료 학생 현황에 표시, **독촉 알림 발송 성공**(앱 알림) → 학생 벨 표시 |
| 학습 성장 분석 | `game_sessions` 집계로 KPI·회차별/주차별 그래프·학습 횟수 구간·학생 성장표 렌더(콘솔 에러 0) |
| 교재 페이지 자동 기록 | 리더 진입 시 2/3(67%) → 3페이지까지 스크롤 후 3/3(100%) 저장, 관리자 상세에 `3/3 · 100%` 표시 |
| 교재 학습시간 | 30초 heartbeat 후 화면·관리자에 1분 누적 표시(열람 6회) |
| 내 교재(마이페이지) | 공부한 교재 1권 · 누적 1분 · 읽은 페이지 3쪽 · 진행률 3/3 100% |
| 콘솔 에러 | 게스트·학생·관리자 주요 경로 전부 **0건** |

## 5. 검증 기록 (2026-12-12)

| 항목 | 결과 |
| --- | --- |
| 로컬 스모크(390×844) 24개 라우트 | 전부 렌더, **콘솔 에러 0** (`qa/report.json`, `qa/*.png`) |
| 라이브 홈·게임·교재·모의고사·TV·공지·랭킹 | 정상 (한국어 UI, Firestore 콘텐츠 표시) |
| 회원가입(이메일) → 로그인 | 성공 (`<테스트 계정 이메일>`) |
| 프로필 생성(닉네임·영문명·사진·국가) | 저장 후 게임 접근 통과 |
| 빈칸 채우기 10문항 완주 | 100점, "학습 이력이 저장되었습니다" → Firestore `game_sessions` 저장 |
| 랭킹 | `QA학습자 100점 · 1위/1명` 표시 |
| 모의고사 무료 체험 | 문제지 PDF 2쪽 렌더 → 답안 저장 → 채점 결과 5/100 (1문항 정답) |
| 단어 매칭(회원 전용) | 시작 화면·카드 5쌍 정상 |
| 비회원 타이핑 | 3문항 정답(300점), 게스트 체험 5회 카운터 동작 |
| PWA 설치 | Chrome 네이티브 설치창 표시 → 취소 시 안내 모달 표시 |
| 교재 웹진 4종 | iframe 뷰어로 1~3과 문장·해설 렌더 (`#/textbooks/korean-basics-1/read`) |
| 말문클릭 TV | 영상 5건 목록·상세(YouTube 임베드)·관련 영상 |
| 공지 | 5건 목록·상세, 조회수 표시 |
| 듣고 따라 말하기 | 교재 2종·20스텝 (공식 교재는 로그인 후) |
| 관리자 | `<관리자 이메일>` 로그인 → 관리자 대시보드·교재/시험/공지/영상 관리 화면 로드 |

## 6. 한영 입트임 이력 (2026-12-26 · v1.1.49 · 관리자)

- 관리자 `#/admin?section=koen-speak` (**🎙️ 한영 입트임 이력**) — 사이드바 `🎙️ 한영 입트임 이력`.
- 학생 앱 `한영 입트임 · KO·EN Speak` (`drive-tikitaka`, https://henry88587113-tech.github.io/drive-tikitaka/) 에서 **구글 로그인 → 이름·소속**을 넣고 말하면,
  `korean-click-flow` Firebase 의 전용 컬렉션에 **텍스트만** 저장된다(음성·영상 파일 없음 · 무료 Spark).
  - `ko_en_speak_users/{uid}` — 이름·소속·이메일 (`owner_user_id` = uid)
  - `ko_en_speak_logs/{autoId}` — 날짜(Asia/Seoul)·언어 모드·원문·교정문·diffParts·hasError·짧은 팁
  - 기존 Firestore 규칙(읽기 공개 · 로그인 사용자 본인 쓰기) 그대로 동작 → **규칙 변경 없음**.
- 관리자 화면은 **읽기 전용** — 열 때 1번, [새로고침]을 누를 때만 다시 Firestore REST 2번 GET(실시간 구독 없음 → 읽기 요금 ₩0).
  - 소속 필터(전체 / 코리언클릭 / 개인 …) · 이름·이메일 검색
  - 학생별 총 연습 횟수 · 최근 연습일 · 오답률 변화(이전 절반 vs 최근 절반 → `↑ 향상` / `↓ 보완 필요` / `→ 유지`) · 오답률
  - 학생을 누르면 최근 20건의 교정 문장을 **교정 전 빨간색(틀린 단어) → 교정 후 초록색**으로 표시
- 순수 로직 `src/lib/koenSpeak.js` · 섹션 `src/components/admin/KoenSpeakSection.jsx` · 테스트 `src/test/koenSpeak.test.js`, `src/test/koenSpeakSection.test.jsx`
