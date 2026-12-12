// V6 객관식 이미지게임 MINI PILOT — 단일 원본(정답 포함).
// STEP 2 파일럿: IMG_005(미용실) / IMG_044(농구) / IMG_030(사무실) × intermediate/advanced = 6문제.
//
// 공식 계약 준수(officialQuestionContract.ts 수정 없음):
// - PublicPayload.options?: string[]  → options: string[4]
// - SecretAnswerPayload.correct_option?: string → correct_option: string (정답 문장 텍스트)
// - Runner 위치 기반 비밀 없는 ID: opt_a/opt_b/opt_c/opt_d (index 0..3)
// - 서버 재판정: selected_option_id → index → options[index] → correct_option 텍스트 비교
//
// 보안 모델:
// - 이 모듈은 Backend(saveGameResult, judgeImageChoiceAnswer)만 import 한다.
// - 클라이언트는 src/data/imageChoicePilotPublic.js(공개 전용)를 사용하며
//   correct_option 에 절대 접근할 수 없다.
// - QuestionBank 기록 없이 fixture 로 격리 운영한다(production 96문제 전환 시 별도 이관).
//
// 각 문제: options.length === 4, 정답 1, 오답 3, options 중복 없음, correct_option 은 options 에 정확히 1번 존재.

export type ChoiceVariant = "text" | "audio";

export interface PilotChoiceQuestion {
  question_code: string;
  image_url: string;
  difficulty: "intermediate" | "advanced";
  choice_variant: ChoiceVariant;
  time_limit: number;
  choice_mode: true;
  options: string[]; // length 4, 각 문장 non-empty, 중복 없음
  correct_option: string; // options 중 정확히 1개와 일치하는 정답 문장 텍스트
}

export const OPTION_POSITION_IDS = ["opt_a", "opt_b", "opt_c", "opt_d"] as const;
export type OptionPositionId = (typeof OPTION_POSITION_IDS)[number];

export const PILOT_CHOICE_QUESTION_CODES = [
  "TEST_IMAGE_V6_PILOT_005_INT",
  "TEST_IMAGE_V6_PILOT_044_INT",
  "TEST_IMAGE_V6_PILOT_030_INT",
  "TEST_IMAGE_V6_PILOT_005_ADV",
  "TEST_IMAGE_V6_PILOT_044_ADV",
  "TEST_IMAGE_V6_PILOT_030_ADV",
] as const;

export const PILOT_CHOICE_QUESTIONS: PilotChoiceQuestion[] = [
  // ===== IMG_005 미용실 =====
  {
    question_code: "TEST_IMAGE_V6_PILOT_005_INT",
    image_url: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q05.png",
    difficulty: "intermediate",
    choice_variant: "text",
    time_limit: 120,
    choice_mode: true,
    options: [
      "손님이 미용사의 머리를 빗으로 빗어 주고 있어요.",
      "미용사가 가위로 손님의 머리카락을 자르고 있어요.",
      "미용사가 거울을 닦으며 손님을 기다리고 있어요.",
      "손님이 의자에서 일어나 가위를 정리하고 있어요.",
    ],
    correct_option: "미용사가 가위로 손님의 머리카락을 자르고 있어요.",
  },
  {
    question_code: "TEST_IMAGE_V6_PILOT_005_ADV",
    image_url: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q05.png",
    difficulty: "advanced",
    choice_variant: "audio",
    time_limit: 120,
    choice_mode: true,
    options: [
      "미용실에서 손님이 직접 빗을 들고 자신의 머리를 빗고 있습니다.",
      "미용사가 빈 갈색 가죽 의자에 앉아 스마트폰을 보며 손님을 기다리고 있습니다.",
      "손님이 서서 미용사의 앞치마 주머니에서 빗을 꺼내 미용사의 머리를 정리해 주고 있습니다.",
      "미용실에서 검은 앞치마를 두른 미용사가 가위로 의자에 앉은 손님의 머리카락을 자르고 있습니다.",
    ],
    correct_option: "미용실에서 검은 앞치마를 두른 미용사가 가위로 의자에 앉은 손님의 머리카락을 자르고 있습니다.",
  },
  // ===== IMG_044 농구 =====
  {
    question_code: "TEST_IMAGE_V6_PILOT_044_INT",
    image_url: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%95/p04.png",
    difficulty: "intermediate",
    choice_variant: "text",
    time_limit: 120,
    choice_mode: true,
    options: [
      "흰 유니폼을 입은 선수가 공을 빼앗아 코트 밖으로 달려가고 있어요.",
      "심판이 코트 한가운데서 공을 드리블하며 득점하고 있어요.",
      "빨간 유니폼을 입은 선수가 농구공을 골대 쪽으로 던지고 있어요.",
      "관중이 코트에 뛰어들어 선수 대신 농구공을 잡고 있어요.",
    ],
    correct_option: "빨간 유니폼을 입은 선수가 농구공을 골대 쪽으로 던지고 있어요.",
  },
  {
    question_code: "TEST_IMAGE_V6_PILOT_044_ADV",
    image_url: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%95/p04.png",
    difficulty: "advanced",
    choice_variant: "audio",
    time_limit: 120,
    choice_mode: true,
    options: [
      "빨간 유니폼 선수가 코트 바닥에 주저앉아 공을 놓친 채 심판의 판정을 기다리고 있습니다.",
      "실내 농구 경기장에서 빨간 유니폼을 입은 선수가 농구공을 골대 쪽으로 던지고 있고, 맞은편 흰 유니폼 선수는 한 팔을 들어 슛을 막으려고 합니다.",
      "흰 유니폼 선수가 관중석으로 올라가 빨간 유니폼 선수에게 음료를 건네며 응원하고 있습니다.",
      "심판이 농구공을 들고 골대 밑 파란색 구역에서 직접 슛 연습을 하고 있습니다.",
    ],
    correct_option: "실내 농구 경기장에서 빨간 유니폼을 입은 선수가 농구공을 골대 쪽으로 던지고 있고, 맞은편 흰 유니폼 선수는 한 팔을 들어 슛을 막으려고 합니다.",
  },
  // ===== IMG_030 사무실 =====
  {
    question_code: "TEST_IMAGE_V6_PILOT_030_INT",
    image_url: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po10.png",
    difficulty: "intermediate",
    choice_variant: "text",
    time_limit: 120,
    choice_mode: true,
    options: [
      "하늘색 셔츠를 입은 남성이 사무용 의자에 앉아 모니터를 보며 양손을 키보드 위에 올려놓고 있어요.",
      "남성이 소파에 누워 펼친 책을 읽으며 필기를 하고 있어요.",
      "여성이 서서 책장에서 파일을 꺼내 서류를 정리하고 있어요.",
      "남성이 창문 앞에 서서 블라인드를 올리며 밖을 바라보고 있어요.",
    ],
    correct_option: "하늘색 셔츠를 입은 남성이 사무용 의자에 앉아 모니터를 보며 양손을 키보드 위에 올려놓고 있어요.",
  },
  {
    question_code: "TEST_IMAGE_V6_PILOT_030_ADV",
    image_url: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po10.png",
    difficulty: "advanced",
    choice_variant: "audio",
    time_limit: 120,
    choice_mode: true,
    options: [
      "남성이 책장 앞에 서서 파일을 꺼내 서류를 정리하고, 창가의 화분에 물을 주고 있습니다.",
      "여성이 관절형 데스크 스탠드를 켜고 소파에 앉아 펼쳐진 책을 읽고 있습니다.",
      "밝은 사무실에서 하늘색 셔츠를 입은 남성이 검은 메쉬 사무용 의자에 앉아 모니터를 바라보며 양손을 키보드 위에 올려놓고 있고, 책상 위에는 머그컵과 서류가 놓여 있습니다.",
      "남성이 블라인드를 내리고 창문에 기대어 검은색 액체가 든 머그컵을 마시고 있습니다.",
    ],
    correct_option: "밝은 사무실에서 하늘색 셔츠를 입은 남성이 검은 메쉬 사무용 의자에 앉아 모니터를 바라보며 양손을 키보드 위에 올려놓고 있고, 책상 위에는 머그컵과 서류가 놓여 있습니다.",
  },
];

export function getPilotChoiceQuestionByCode(code: string): PilotChoiceQuestion | undefined {
  return PILOT_CHOICE_QUESTIONS.find((q) => q.question_code === code);
}

export function isPilotChoiceCode(code: string): boolean {
  return PILOT_CHOICE_QUESTIONS.some((q) => q.question_code === code);
}

/** 위치 기반 비밀 없는 ID(opt_a..opt_d) → index(0..3) 변환. */
export function positionIdToIndex(id: string): number {
  return (OPTION_POSITION_IDS as readonly string[]).indexOf(String(id || ""));
}

/**
 * 서버 권위 재판정.
 * - selected_option_id(opt_a..opt_d) → index → options[index] 텍스트 추출
 * - 추출 텍스트 === correct_option 텍스트 비교(내용 기반, 클라이언트 isCorrect/score 무시)
 */
export function rejudgeChoiceAnswer(
  question_code: string,
  selected_option_id: string
): { ok: false; error: string } | { ok: true; is_correct: boolean; score: number; correct_option: string; selected_text: string } {
  const q = getPilotChoiceQuestionByCode(question_code);
  if (!q) return { ok: false, error: "question_not_found" };
  const idx = positionIdToIndex(selected_option_id);
  if (idx < 0 || idx >= q.options.length) return { ok: false, error: "invalid_option_id" };
  const selectedText = q.options[idx] ?? "";
  const isCorrect = selectedText === q.correct_option;
  return {
    ok: true,
    is_correct: isCorrect,
    score: isCorrect ? 10 : 0,
    correct_option: q.correct_option,
    selected_text: selectedText,
  };
}