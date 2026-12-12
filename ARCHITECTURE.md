# 말문클릭 Architecture

이 문서는 말문클릭(malmoonclick) 전체 구조의 설계 기준이다. 모든 기능 변경·리팩터링·확장 전에 반드시 이 문서를 먼저 확인한다. 이 문서는 설계도이지 실행 코드가 아니며, 본문에 기술된 구조와 실제 코드가 다를 때는 "현재 구조상 위험 영역(§13)"을 우선 참고한다.

---

## 1. 설계 원칙

말문클릭은 **아파트 층별 구조**를 기본으로 한다.

- 1층 기능은 1층 코드 안에서, 2층 기능은 2층 코드 안에서 관리한다.
- 서로의 전선이 불필요하게 섞이지 않는다.
- 한 게임의 수정이 다른 게임의 동작을 바꾸지 않는다.
- 공통 기능은 "정말 여러 게임에서 동일하게 동작할 때만" 공통 layer에 둔다.
- 게임 전용 규칙은 해당 게임 영역 안에서만 관리한다.
- 오류 발생 시 어느 코드 경로를 봐야 하는지 즉시 알 수 있어야 한다.
- 수정·삭제·확장 시 다른 영역에 미치는 영향이 최소화되어야 한다.
- 서버 권위 로직(판정·점수·보안·저장)을 클라이언트가 임의로 복제하지 않는다.

---

## 2. Layer 구조

말문클릭은 5계층 구조를 기본 원칙으로 한다.

### LAYER 1 — 화면 / UI
- React 화면 렌더링, 버튼, 입력, 사용자 이벤트, 표시 상태.
- 위치: `src/pages`, `src/components`, `src/components/games/*Runner.jsx`.
- 이 계층에서는 복잡한 판정 알고리즘을 새로 만들지 않고, 데이터베이스 정책을 결정하지 않으며, 다른 게임의 내부 상태를 직접 조작하지 않는다.

### LAYER 2 — 게임 전용 도메인
- 각 게임 고유의 규칙. 문제 normalize, 게임 전용 answer mapping, 게임 전용 aliases, 해당 게임만의 progress 규칙, 해당 게임만의 review adapter, 해당 게임만의 판정 전처리.
- 위치: 게임별 util/domain 파일(`src/lib/<game>Utils.js`) 및 `base44/shared/<game>Judge.ts`, 게임별 lexicon/dictionary.
- 다른 게임이 이 내부 규칙을 직접 참조하지 않도록 한다.

### LAYER 3 — 공통 게임 인프라
- 정말 여러 게임에서 동일하게 동작하는 기능만 둔다. 점수 공통 규칙, answerRecord 공통 필드, 결과 저장, 음성 player, 공통 access gate, 공통 viewport, 공통 버튼 UI.
- 위치: `src/lib/gameRulesConfig.js`, `src/lib/gameEngine.js`, `src/hooks/useSpeechPlayer.js`, `src/hooks/useGameAccessGate.js`, `src/hooks/useMobileGameViewport.js`, `base44/shared/scoringConfig.ts`.
- **게임마다 UX가 다른 정책은 공통 layer에 넣지 않는다.** (예: "모든 게임 답 후 800ms 자동 이동"은 게임마다 UX가 다르면 공통 정책이 될 수 없다. 자세한 것은 §6, §13 참고.)

### LAYER 4 — 서비스 / API 경계
- Frontend가 Base44 Function을 호출하는 경계. 권장 흐름: UI → service/domain adapter → base44 function.
- 위치: `src/services/*`, `src/hooks/*` (조회 훅).
- 현재 일부 영역은 service를 거치고 일부는 직접 `base44.functions.invoke(...)`를 호출한다. 기존 직접 invoke 코드는 이 문서 작업 범위에서 이동하지 않는다.

### LAYER 5 — Backend 권위 로직
- 서버 판정, 저장, 보안, 권위 있는 데이터 검증, shared contract.
- 위치: `base44/functions/*`, `base44/shared/*`, `base44/entities/*`, `base44/workflows/*`.
- 클라이언트가 서버 권위 로직을 임의로 복제하지 않도록 한다.

---

## 3. 게임별 독립 경계

각 게임은 하나의 독립된 "층"으로 본다. 한 게임의 변경은 해당 게임 영역 안에서 해결한다.

- Dictation 변경 → Dictation Runner → Dictation domain/util → Dictation judge → Dictation backend/shared.
- ImageWordTyping 변경 → ImageWordTyping Runner → ImageWordTyping util/domain → beginner lexicon → beginner judge.
- SentenceOrder 변경 → SentenceOrder Runner → sentenceOrderUtils → (필요 시) backend judge.

한 게임 문제를 다른 게임 파일 수정으로 우회하지 않는다. 게임 전용 lexicon/dictionary/aliases는 해당 게임 영역(또는 `base44/shared` 내 게임 전용 파일)에만 존재한다.

---

## 4. 공통 코드에 들어갈 수 있는 기준

- 동일한 동작이 **실제로 2개 이상의 게임에서 동일하게** 사용될 때.
- 게임별 분기(if gameType === ...) 없이도 동작할 때.
- 예: 점수 스케일(`scoringConfig.ts`), answerRecord 공통 필드(`gameEngine.js` createAnswerRecord), 음성 player 훅, access gate, mobile viewport.

---

## 5. 공통 코드에 들어가면 안 되는 기준

- 게임마다 UX·지연 시간·정책이 다를 때. (예: 자동 다음 문제 이동 시간, 오답 시 재시도 여부, 선택지 vs 타이핑 입력.)
- 한 게임만 사용하는 규칙일 때.
- 공통 config에 게임별 예외(if/else)가 누적될 때.
- 공통 컴포넌트가 게임별 데이터 모양(필드명, 표시 분기)을 점점 더 많이 알아야 할 때.

---

## 6. Frontend → Backend 데이터 흐름

권장 흐름:

```
UI(LAYER 1) → service/domain adapter(LAYER 4) → base44 function(LAYER 5)
```

- 판정은 클라이언트가 임의 판정하지 않고 Backend 권위 judge function을 호출한다.
- 결과 저장은 공통 `saveGameResult` / `saveRelayResult` function을 경유한다.
- 문제 출제는 `getPracticeTypingQuestions` / `createRelayPracticePlan` / 게임별 출제 function을 경유한다.
- 기존에 UI가 직접 `base44.functions.invoke(...)`를 호출하는 영역이 있다면, 새 기능에서는 service 경유를 우선하되 기존 코드는 강제 이동하지 않는다.

---

## 7. GameRunner 수정 규칙

- 한 GameRunner의 자동/수동 다음 문제 정책·지연 시간·입력 방식은 해당 Runner 안에서만 관리한다.
- 다른 GameRunner의 내부 상태(`answerRecords`, `currentIndex`, 타이머 ref)를 직접 참조하지 않는다.
- 자동 이동 타이머는 feedback/locked/answered 같은 answer-state 변화만으로 삭제되지 않아야 하며, 오직 (A)문제 index 변경 (B)컴포넌트 언마운트 (C)사용자 수동 next 시에만 clear한다.
- 수동 "다음 문제" 버튼과 자동 이동이 같이 있을 때는 둘 중 하나가 먼저 발생하면 다른 쪽 timer를 clear해 1회 advance만 보장한다.
- 자동 이동 정책을 전역 공통 config로 올리기 전에, 실제로 모든 게임이 동일 UX를 원하는지 확인한다(현재 동일하지 않음 — §13 참고).

---

## 8. Backend Function 수정 규칙

- 판정 judge function은 서버 권위다. 클라이언트가 판정 결과를 임의로 덮거나 복제하지 않는다.
- 비밀 정답(`secret_answer_payload_json`)은 클라이언트 응답에 절대 포함하지 않고, public DTO만 반환한다.
- 여러 function이 공유하는 로직은 `base44/shared/*`에 한 번만 둔다(복사 금지).
- function 시그니처/contract 변경 시 호출하는 service·hook·Runner에 미치는 영향을 점검한다.

---

## 9. Review 기능 수정 규칙

- `PreviousQuestionReview`는 표시만 담당한다.
- 게임별 데이터 모양(필드, 표시 분기)은 GameRunner → 게임 전용 review adapter/data model에서 정제하여 넘기고, 공통 표시 컴포넌트가 게임을 직접 식별하는 if/else를 계속 늘리지 않는다.
- 게임이 늘어날수록 공통 컴포넌트가 거대해지는 위험이 있으므로, 신규 게임의 review는 adapter 형태를 우선한다(기존 코드는 이 문서 범위에서 리팩터링하지 않는다).

---

## 10. 새 게임 추가 규칙

1. 게임 전용 Runner, 전용 util/domain, 전용 judge(shared 또는 function)를 해당 게임 영역에 만든다.
2. 공통 infra(score, answerRecord, speech, access gate)는 재사용하고, 게임 전용 정책은 해당 게임 안에 둔다.
3. 게임 메타데이터(code/name/route/levels/relaySupported)는 단일 소스에만 등록한다(현재 중복됨 — §13 참고).
4. 라우트는 `src/App.jsx`에 1회만 등록한다.
5. Review 표시는 게임 전용 adapter/data를 통해 공통 컴포넌트에 넘긴다.

---

## 11. 변경 범위 규칙

- 요청받은 feature boundary 안의 파일만 수정한다.
- shared 파일 수정이 정말 필요한지 먼저 묻고, 사용 범위를 확인한다.
- 한 게임 수정 때문에 다른 게임 behavior가 바뀌면 안 된다.
- 관련 없는 리팩터링을 같이 하지 않는다.
- 작업 종료 시 실제 변경 파일 목록을 보고하고, 범위 밖 변경이 생기면 원복한다.
- 자세한 체크리스트는 `docs/CHANGE_BOUNDARY_CHECKLIST.md`를 따른다.

---

## 12. 금지 사항

- 게임 전용 규칙을 다른 게임 파일에서 직접 참조/수정.
- 게임마다 다른 정책을 공통 config로 억지 올리기.
- 클라이언트에서 서버 권위 판정/비밀 정답 복제.
- 한 GameRunner의 자동 이동 정책을 다른 GameRunner에 복사하여 따로 유지.
- 공통 표시 컴포넌트에 게임별 분기를 무한히 누적.
- 라우트/게임 메타데이터를 여러 파일에 중복 정의.
- 요청 범위 밖 리팩터링·파일 이동.
- 기능 변경 전 이 문서(ARCHITECTURE.md)를 확인하지 않고 작업 시작.

---

## 13. 현재 구조상 위험 영역

> 이 항목은 실제 코드를 기준으로 감사한 결과이며, 이번 작업에서는 수정하지 않고 보고만 한다.

### 13.1 자동 다음 문제 정책 충돌 (위험: HIGH)
- `src/lib/gameRulesConfig.js` `COMMON_GAME_RULES`: `advanceAfterAnswer: true`, `feedbackDelayMs: 800`, `wrongFeedbackDelayMs: 1200` → "정답 800ms / 오답 1200ms 자동 이동"을 공통 정책으로 선언.
- `src/components/games/NextQuestionButton.jsx`: "manual user progression after feedback" 수동 다음 문제 버튼 개념 존재.
- 실제 각 GameRunner(Listening/Dictation/FillBlank/Tikitaka/WrongSentence/SentenceOrder/ImageSceneChoice 등): `AUTO_NEXT_DELAY_MS = 800` 기반 자동 `setTimeout → handleNextQuestion` 구조가 존재(정답·오답 모두 800ms 균일). 오답 1200ms는 실제 동작과 다름.
- `SentenceOrderGameRunner.jsx`: 미사용 상수 `SENTENCE_ORDER_CORRECT_DELAY_MS = 2000`(legacy)와 실사용 `AUTO_NEXT_DELAY_MS = 800`가 동시 존재 + 수동 "다음 문제" 버튼 주석/렌더 동시 존재.
- 충돌 요약: 선언(800/1200ms 공통) · 버튼(수동) · 실제(정답·오답 800ms 균일) · legacy(2s)가 한 게임 안에 혼재.
- 향후 single source 후보: 게임별 자동 이동 정책을 각 Runner에만 두거나, 정말 공통일 때만 `gameRulesConfig`의 실사용 값 하나로 통일. (오답 지연·수동/자동 여부도 함께 정리 필요.)

### 13.2 게임 메타데이터 중복 정의 (위험: HIGH)
- 게임 code/name/route/levels/available/relaySupported가 최소 4곳에 중복:
  - `src/lib/gameCatalog.js` (`GAME_CATALOG`: code, name, to/route, levels, available, status)
  - `src/lib/gameStartConfig.js` (`GAME_START_CONFIG`: name, singleRoutes, levels, relaySupported; `RELAY_ADMIN_TEST_GAMES` 별도 리스트)
  - `src/lib/practiceConfig.js` (`PRACTICE_GAMES`: code, label, available; `PRACTICE_ROUTES`; `VALID_PRACTICE_GAMES`)
  - `src/App.jsx` 실제 `<Route>` 등록(단일 사실 소스).
- 데이터 불일치 예:
  - `wrong_sentence`: gameCatalog `available:true` vs practiceConfig `available:false`.
  - `image_word_typing`: practiceConfig의 `PRACTICE_GAMES`/`PRACTICE_ROUTES`에 누락.
  - `verb_typing`: practiceConfig에 누락(gameStartConfig에는 존재).
  - `relaySupported`가 gameStartConfig에만 있고 gameCatalog/practiceConfig와 분리.
- 향후 single source 후보: `gameCatalog`를 메타데이터 단일 소스로 삼고, gameStartConfig/practiceConfig는 catalog에서 파생(relay/라우트만 보강). App.jsx 라우트는 catalog에서 생성 권장.

### 13.3 PreviousQuestionReview 게임 분기 누적 (위험: MEDIUM)
- `src/components/games/PreviousQuestionReview.jsx`: `image_word_typing`(choice), `listening`, `fill_blank`, `tikitaka`, `wrong_sentence`, `listening_dictation`(dictationPrompt 우선), 관리용 label(`isManagementLabel`) 분기가 공통 컴포넌트 안에 누적.
- 위험: 게임이 늘어날수록 공통 표시 컴포넌트가 게임별 지식을 계속 흡수 → 거대 if/else.
- 권장 구조: GameRunner → 게임 전용 review adapter/data model → PreviousQuestionReview는 표시만. (이번 작업에서 리팩터링하지 않음.)

### 13.4 동일 정책 복사 / Client-Backend drift (위험: MEDIUM)
- 800ms 자동 이동 타이머 로직이 각 GameRunner에 개별 복사되어 유지됨.
- 일부 판정/정규화 로직이 client util(`src/lib/*Utils.js`)과 `base44/shared/*` 양쪽에 존재 → drift 위험. (예: textAnswerUtils, sentenceOrderUtils, fillBlankJudge 등.)
- 향후: 게임별 판정은 backend 권위 1개, client는 표시용 normalize만.

### 13.5 API 호출 경계 혼합 (위험: LOW-MEDIUM)
- service layer 사용: `rankingService`, `pricingService`, `notificationService`, `reviewService`, `partnerService`, `questionMaterialService`, `relayPracticeService` 등.
- 직접 invoke 추정: 일부 GameRunner/Page가 `base44.functions.invoke(...)` 직접 호출.
- 향후 기준: 신규 기능은 service 경유 우선. 기존 직접 invoke는 강제 이동 금지.

### 13.6 하나의 파일 다중 책임 (위험: MEDIUM)
- 일부 GameRunner가 한 파일에서 판정 호출·상태 관리·자동 이동 타이머·결과 저장·UI 렌더를 모두 수행(파일 길이 500~600줄).
- 향후: Runner는 UI·상태에 집중하고, 타이머/저장은 작은 hook·service로 분리 검토(강제 아님).

---

## 14. Current Pending Work

> 아래 두 작업은 미완료 상태로 기록한다. 이번 아키텍처 작업에서는 수정하지 않는다.

### A. Dictation 이전 문제 표시 불일치
- 현재 구조에는 `record.dictationPrompt` 및 PreviousQuestionReview의 dictationPrompt 우선 사용 구조가 이미 존재.
- 실제 사용자 테스트: 본문제 음성 정상, 이전 문제 보기 음성 정상, 그러나 화면 글자는 다른 단어가 표시되는 현상 발생.
- 다음 작업에서는 단순 fallback 추가가 아니라 `record.questionIndex` · `record.questionCode` · `record.prompt` · `record.dictationPrompt` · PreviousQuestionReview `viewIndex` · 실제 선택 record 매칭을 추적해야 한다.

### B. ImageWordTyping beginner lexicon 누락
- 현재 IMG_021의 scene facts에는 노년 여성이 존재하나 beginner lexicon에 `할머니`가 누락된 상태로 확인됨.
- 이전 작업에서 예정한 IMG_001 ~ IMG_048 scene facts ↔ beginner lexicon 전체 감사가 아직 완료되지 않음.