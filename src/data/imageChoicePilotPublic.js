// V6 객관식 이미지게임 MINI PILOT — 클라이언트 공개 전용 fixture.
// 공식 계약 PublicPayload.options?: string[] 형태를 그대로 사용.
// 정답(correct_option) 절대 포함 금지. base44/shared/imageChoicePilotQuestions.ts 와
// 공개 필드를 수동으로 동기화해야 한다(정답은 해당 파일에만 존재).
//
// RUNNER 는 이 데이터만 사용한다. 판정은 Backend(judgeImageChoiceAnswer)에서,
// 최종 저장 재채점은 saveGameResult(choice_mode 분기)에서 수행한다.
//
// Runner 는 options 배열의 인덱스로 위치 기반 비밀 없는 ID를 생성한다:
//   index 0 = opt_a, 1 = opt_b, 2 = opt_c, 3 = opt_d
// 이 ID는 정답 정보를 포함하지 않는다.

export const PILOT_CHOICE_PUBLIC = [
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
  },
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
  },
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
  },
];