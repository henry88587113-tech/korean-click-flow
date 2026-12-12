# Change Boundary Checklist

말문클릭의 모든 기능 변경·리팩터링·확장 작업 전에 이 체크리스트를 반드시 작성한다. 구조 기준은 `ARCHITECTURE.md`를 따른다.

> 이 문서는 작업 범위를 명확히 하여, 한 게임/기능 수정이 다른 영역에 의도치 않은 영향을 주는 것을 막기 위한 것이다.

---

## 작업 전 — 범위 확정

### 1. 이번 변경 대상 feature는 무엇인가?
- (예: SentenceOrder 자동 다음 문제 정책, Dictation 이전 문제 표시, ImageWord beginner lexicon)
- 명확히 한 문장으로 적는다.

### 2. 수정 예상 파일 목록은?
- 요청된 feature boundary 안의 파일만 나열한다.
- LAYER 매핑: UI(L1) / 게임 도메인(L2) / 공통 infra(L3) / service(L4) / backend(L5).

### 3. shared 파일 수정이 정말 필요한가?
- `base44/shared/*`, `src/lib/gameRulesConfig.js`, `src/lib/gameEngine.js` 등 공통 파일을 수정하려면 사유를 적는다.
- "정말 여러 게임에서 동일하게 동작"하는지 확인. 게임마다 다르면 shared가 아니다.

### 4. shared 파일을 사용하는 다른 feature는?
- 해당 shared 파일을 import하는 모든 파일을 확인한다.
- 변경이 다른 feature의 behavior를 바꾸지 않는지 확인.

---

## 작업 전 — 정책 분류

### 5. 게임 정책 변경인가, 공통 정책 변경인가?
- 게임 정책 → 해당 게임 영역 안에서만. 공통 config에 올리지 않는다.
- 공통 정책 → 실제로 모든 게임이 동일 UX인지 확인. 아니면 공통으로 올리지 않는다.

### 6. Backend contract 변경 여부?
- function 시그니처/응답 스키마/엔티티 필드 변경 시, 호출하는 service·hook·Runner에 미치는 영향을 나열.
- 비밀 정답이 클라이언트 응답에 노출되지 않는지 확인.

### 7. 기존 데이터 migration 필요 여부?
- 엔티티 필드 추가/변경 시 기존 레코드 영향 확인. 기본값/nullable 처리.

---

## 작업 중 — 범위 유지

### 8. 관련 테스트 범위?
- 변경한 경로의 기존 테스트 파일 목록. (이번 작업에서는 테스트 수정 금지.)
- 영향받는 게임의 Runner/judge 테스트를 식별.

### 9. 범위 외 파일을 수정했는가?
- 허용 파일 외 수정이 생기면 즉시 원복.
- "관련 없는 리팩터링"이 끼어들지 않았는지 점검.

---

## 작업 후 — 검증

### 10. 작업 종료 시 실제 변경 파일은?
- git diff / 변경 파일 목록을 최종 확인.
- 예상 목록(항목 2)과 일치하는지 비교.

### 11. 변경 전/후 behavior가 달라지는 영역은?
- 의도한 변경 영역: (나열)
- 의도하지 않은 영향 영역: (없어야 함)

### 12. 요청하지 않은 behavior가 바뀌지 않았는가?
- 다른 게임의 판정/점수/음성/자동 이동/라우팅/UI가 바뀌지 않았는지 최종 확인.
- 자동/수동 다음 문제 정책, 음성, 점수, 오답복습, 로그인, 관리자, 결제, i18n, 라우팅은 요청이 없으면 건드리지 않는다.

---

## 금지
- 요청 범위 밖 파일 수정.
- shared 코드를 "공통이 아닌데도" 수정.
- 게임별 정책을 전역 config로 올리기 전 사용 범위 확인 생략.
- 한 게임 수정으로 다른 게임 behavior 변경.
- 작업 종료 시 변경 파일 목록 미보고.
- 범위 밖 변경을 원복 없이 방치.

---

## RELEASE GAME LOCKS (출시 전 정상 검증 완료 게임)

아래 게임은 출시 전 정상 검증을 통과한 상태다. 다른 작업에서 실수로 수정하지 않도록 LOCK 대상으로 관리한다.

### LOCK 대상 목록

1. 타이핑게임 (초/중/고)
2. 동사타이핑 (초/중/고)
3. 문장나열 (초/중/고)
4. 맞는 문장·틀린 문장 찾기 (초/중/고)
5. 초성 AI 스무고개
6. 빈칸채우기 (초/중/고)
7. 티키타카 (초/중/고)
8. 듣기 (초/중/고)
9. 듣고 받아쓰기 (초/중/고)
10. 이미지 단어 찾기 (초/중/고)
11. 문장 연결 AI (중급 M001~M010 / 고급 A001~A010)

### LOCK 기본 규칙

- LOCK 게임은 다른 기능 수정 시 수정 금지.
- 관련 없는 공용 리팩터링 때문에 LOCK 게임을 건드리지 말 것.
- 문제가 새로 발견된 경우에만 해당 게임 LOCK 해제.
- 수정 범위는 해당 게임의 필요한 파일/분기만.
- 수정 후 테스트/빌드/실사용 검증을 다시 통과하면 다시 LOCK.
- 공용 파일 수정이 필요한 경우 LOCK 게임 영향 여부를 먼저 확인.
- 공용 파일을 수정하더라도 LOCK 게임의 기존 동작은 반드시 회귀 검증.
- "정리", "리팩터링", "코드 통합" 목적으로 LOCK 게임 구조를 바꾸지 말 것.

### 특별 보호 항목

[Typing]
- 현재 정상 동작 보호.
- 기존 quit-modal timer 테스트 3건은 legacy test issue로 별도 관리. 제품 코드 문제로 오인하여 임의 수정하지 말 것.

[Dictation]
- DictationGameRunner의 오디오 타이밍 안정화 로직 보호.
- next-question audio settling/cancellation 로직 수정 금지.

[ImageWordTyping]
- V5 beginner 48 pool 보호.
- legacy beginner pool 재활성화 금지.
- resolveImageWordTarget 판정 구조 보호.
- retry targetWords/questionAliases/targetWordCount metadata 보호.
- lexicon 누락 단어 수정 시 해당 IMG_### lexicon만 국소 수정.

[SentenceChain AI]
- 현재 fast path 보호: M001~M010 / A001~A010.
- turn1/turn2 FAST_REFERENCE_ROUTE 보호.
- exact accumulated + exact answer 조건 유지.
- 불일치 시 LLM fallback.
- 모델/프롬프트/20초 타이머/UI 임의 변경 금지.

[WrongAnswerPractice]
- 현재 gameType별 retry 분기 보호: sentence_order / listening / listening_dictation / image_word_typing / wrong_sentence / fill_blank / tikitaka / verb_typing.
- 새 게임 retry 수정 시 기존 분기 침범 여부를 반드시 검증.

### 향후 오류 수정 절차

1. 오류가 발생한 게임/난이도 확인
2. 관련 파일과 실제 원인만 진단
3. LOCK된 다른 게임 영향 확인
4. 최소 범위 수정
5. 해당 게임 테스트
6. 공용 파일 수정 시 관련 LOCK 게임 회귀 테스트
7. npm run build
8. 실제 사용 확인
9. PASS 후 다시 LOCK

한 번에 여러 게임을 묶어서 수정하지 말 것.