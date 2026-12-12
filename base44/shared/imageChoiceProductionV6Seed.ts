// =============================================================================
// IMAGE GAME V6 — PRODUCTION CANONICAL SEED (96 questions)
// =============================================================================
// 목적: QuestionBank Import용 단일 canonical manifest.
//   - image game V6 전용.
//   - frontend에서 직접 import 금지.
//   - 다른 게임에서 import 금지.
//   - runtime source-of-truth로 사용하지 않음.
//   - QuestionBank import 스크립트만 이 배열을 읽어 DB에 INSERT 한다(별도 단계).
//
// 보안:
//   - public_payload.options 에는 정답 정보 절대 없음.
//   - secret_answer_payload.correct_option 에만 정답 문장 텍스트 존재.
//   - correct_option은 options 중 정확히 1개와 일치.
//
// 출처 표기 (SOURCE):
//   PILOT        : base44/shared/imageChoicePilotQuestions.ts 검수본 그대로 (IMG_005/030/044)
//   USER_PROVIDED: 사용자가 본 단계에서 명시한 최종 문장 (IMG_009 INT/ADV, IMG_019 INT/ADV, IMG_018 ADV)
//   SCENE_FACTS : imageWordV5SceneFacts.json 기반 생성 (그 외 전부)
//   ※ IMG_018 INT는 사용자 명시분이 없어 SCENE_FACTS 생성(ADV만 USER_PROVIDED tail).
//
// 정답 위치 (difficulty별 48문제 = A12/B12/C12/D12):
//   PILOT 고정: IMG_005 INT=B/ADV=D, IMG_030 INT=A/ADV=C, IMG_044 INT=C/ADV=B
//   나머지 45문제는 순환 배치로 균형 맞춤.
//   RUNTIME OPTION SHUFFLE = NO (저장된 배열 순서 그대로 사용).
// =============================================================================

export type V6Difficulty = "intermediate" | "advanced";
export type V6ChoiceVariant = "text" | "audio";
export type V6Position = "A" | "B" | "C" | "D";

export interface V6ProductionRecord {
  question_code: string;
  image_code: string;
  game_type: "image_word_typing";
  language: "korean";
  difficulty: V6Difficulty;
  public_payload: {
    image_url: string;
    options: string[];
    choice_mode: true;
    choice_variant: V6ChoiceVariant;
    time_limit: number;
  };
  secret_answer_payload: {
    correct_option: string;
  };
  scoring_policy: {
    points_correct: 10;
    points_wrong: 0;
  };
  source: "PILOT" | "USER_PROVIDED" | "SCENE_FACTS";
}

const POS_INDEX: Record<V6Position, number> = { A: 0, B: 1, C: 2, D: 3 };

const IMAGE_URLS: Record<string, string> = {
  IMG_001: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q01.png",
  IMG_002: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q02.png",
  IMG_003: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q03.png",
  IMG_004: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q04.png",
  IMG_005: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q05.png",
  IMG_006: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q06.png",
  IMG_007: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q07.png",
  IMG_008: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q08.png",
  IMG_009: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q09.png",
  IMG_010: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%92/q010.png",
  IMG_011: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set001/q01.png",
  IMG_012: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set001/q02.png",
  IMG_013: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set001/q03.png",
  IMG_014: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set001/q04.png",
  IMG_015: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set001/q05.png",
  IMG_016: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set001/q06.png",
  IMG_017: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set001/q07.png",
  IMG_018: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set001/q08.png",
  IMG_019: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set001/q09.png",
  IMG_020: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set001/q10.png",
  IMG_021: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po01.png",
  IMG_022: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po014.png",
  IMG_023: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po02.png",
  IMG_024: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po03.png",
  IMG_025: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po05.png",
  IMG_026: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po06.png",
  IMG_027: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po07.png",
  IMG_028: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po08.png",
  IMG_029: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po09.png",
  IMG_030: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%93/po10.png",
  IMG_031: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%94/po1.png",
  IMG_032: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%94/po11.png",
  IMG_033: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%94/po2.png",
  IMG_034: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%94/po3.png",
  IMG_035: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%94/po4.png",
  IMG_036: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%94/po5.png",
  IMG_037: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%94/po6.png",
  IMG_038: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%94/po7.png",
  IMG_039: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%94/po8.png",
  IMG_040: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%94/po9.png",
  IMG_041: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%95/p01.png",
  IMG_042: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%95/p02.png",
  IMG_043: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%95/p03.png",
  IMG_044: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%95/p04.png",
  IMG_045: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%95/p05.png",
  IMG_046: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%95/p06.png",
  IMG_047: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%95/p07.png",
  IMG_048: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set00%EF%BC%95/p08.png",
};

function q(
  image_code: string,
  difficulty: V6Difficulty,
  position: V6Position,
  options: [string, string, string, string],
  choice_variant: V6ChoiceVariant,
  source: V6ProductionRecord["source"]
): V6ProductionRecord {
  const num = image_code.replace("IMG_", "");
  const code = `image_v6_${difficulty === "intermediate" ? "int" : "adv"}_${num.padStart(4, "0")}`;
  const correct_option = options[POS_INDEX[position]];
  return {
    question_code: code,
    image_code,
    game_type: "image_word_typing",
    language: "korean",
    difficulty,
    public_payload: {
      image_url: IMAGE_URLS[image_code],
      options: [...options],
      choice_mode: true,
      choice_variant,
      time_limit: 120,
    },
    secret_answer_payload: { correct_option },
    scoring_policy: { points_correct: 10, points_wrong: 0 },
    source,
  };
}

// =============================================================================
// V6 PRODUCTION SEED — 96 records (IMG_001~048 × INT/ADV)
// =============================================================================
export const V6_PRODUCTION_SEED: V6ProductionRecord[] = [
  q("IMG_001", "intermediate", "D", [
    "창구 직원이 ATM 앞에서 파란색 카드를 꺼내고 있어요.",
    "남성이 대기 줄에 서서 파란색 카드를 정리하고 있어요.",
    "창구 직원이 파란색 셔츠를 입고 남성에게 카드를 건네고 있어요.",
    "파란색 셔츠를 입은 남성이 창구 직원에게 파란색 카드를 건네고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_001", "advanced", "A", [
    "은행 창구에서 파란색 셔츠를 입은 남성이 남색 재킷을 입은 직원에게 파란색 카드를 건네고 있고, 뒤쪽에는 대기 줄이 서 있습니다.",
    "ATM 앞에서 파란색 셔츠 남성이 직원에게 카드를 받아가고 있습니다.",
    "창구 직원이 파란색 셔츠를 입고 남성에게 남색 재킷을 건네고 있습니다.",
    "대기 줄에 선 사람들이 창구 직원에게 파란색 카드를 나눠주고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_002", "intermediate", "A", [
    "우체국 카운터에서 여성이 골판지 상자를 저울 위에 올려놓고 있어요.",
    "여성이 우표 진열대에서 골판지 상자를 꺼내고 있어요.",
    "카운터 안쪽 직원이 상자를 들고 창밖으로 나가고 있어요.",
    "두 여성이 우체국 밖에서 상자를 주고받고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_002", "advanced", "B", [
    "우체국 밖에서 두 여성이 골판지 상자를 들고 서로에게 건네고 있습니다.",
    "우체국 카운터에서 베이지색 니트를 입은 여성이 골판지 상자를 디지털 저울 위에 올려놓고 있고, 맞은편 남색 조끼를 입은 직원이 상자에 손을 대고 있습니다.",
    "카운터 안쪽 직원이 우표 진열대에서 상자를 꺼내 여성에게 건네주고 있습니다.",
    "베이지색 니트 여성이 우표를 사기 위해 상자를 선반에 올려놓고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_003", "intermediate", "B", [
    "학생이 칠판 앞으로 나와 분필로 글을 쓰고 있어요.",
    "초록색 칠판 앞에 선 남성이 학생들을 향해 분필을 들고 서 있어요.",
    "남성이 교실 뒤쪽에서 학생들을 관찰하고 있어요.",
    "학생들이 칠판 앞에 서서 남성에게 질문하고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_003", "advanced", "C", [
    "교실 뒤쪽에 선 남성이 학생들이 칠판에 쓰는 것을 지켜보고 있습니다.",
    "노란색 상의 학생이 칠판 앞으로 나와 분필로 글을 쓰고 있습니다.",
    "교실에서 초록색 칠판 앞에 선 남성이 분필을 든 채 앉아 있는 학생들을 향하고 있고, 노란색 상의를 입은 학생이 손을 들고 있습니다.",
    "남성이 칠판에서 내려와 파란색 배낭을 정리하고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_004", "intermediate", "C", [
    "여성이 계산대 안으로 들어가 바코드를 스캔하고 있어요.",
    "남성이 보라색 바구니를 들고 냉장고로 걸어가고 있어요.",
    "편의점 계산대에서 남성이 바코드 스캐너로 물건을 스캔하고 있어요.",
    "여성이 바코드 스캐너를 들고 남성에게 물건을 팔고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_004", "advanced", "D", [
    "편의점 냉장고 앞에서 여성이 바코드 스캐너로 음료를 스캔하고 있습니다.",
    "남성이 보라색 바구니를 들고 냉장고에서 음료를 꺼내고 있습니다.",
    "여성이 계산대 안에서 바코드 스캐너로 남성의 조끼를 스캔하고 있습니다.",
    "편의점 계산대에서 남색 조끼를 입은 남성이 오른손에 든 바코드 스캐너를 계산대 위 물건에 대고 있고, 맞은편 여성이 보라색 바구니를 들고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_005", "intermediate", "B", [
    "손님이 미용사의 머리를 빗으로 빗어 주고 있어요.",
    "미용사가 가위로 손님의 머리카락을 자르고 있어요.",
    "미용사가 거울을 닦으며 손님을 기다리고 있어요.",
    "손님이 의자에서 일어나 가위를 정리하고 있어요.",
  ], "text", "PILOT"),
  q("IMG_005", "advanced", "D", [
    "미용실에서 손님이 직접 빗을 들고 자신의 머리를 빗고 있습니다.",
    "미용사가 빈 갈색 가죽 의자에 앉아 스마트폰을 보며 손님을 기다리고 있습니다.",
    "손님이 서서 미용사의 앞치마 주머니에서 빗을 꺼내 미용사의 머리를 정리해 주고 있습니다.",
    "미용실에서 검은 앞치마를 두른 미용사가 가위로 의자에 앉은 손님의 머리카락을 자르고 있습니다.",
  ], "audio", "PILOT"),
  q("IMG_006", "intermediate", "D", [
    "남성이 컨베이어 벨트에서 캐리어를 직원에게 건네고 있어요.",
    "직원이 파란 배낭을 메고 카운터 밖으로 나가고 있어요.",
    "남성이 정보 전광판 앞에서 여권을 확인하고 있어요.",
    "공항 체크인 카운터에서 남성이 직원에게 여권을 건네고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_006", "advanced", "A", [
    "공항 체크인 카운터에서 베이지색 재킷을 입은 남성이 남색 유니폼을 입은 직원에게 여권을 건네고 있고, 옆에는 파란색 캐리어가 놓여 있습니다.",
    "공항 대기석에서 남성이 파란색 캐리어를 열어 여권을 꺼내고 있습니다.",
    "직원이 파란 배낭을 메고 컨베이어 벨트로 캐리어를 옮기고 있습니다.",
    "남성이 정보 전광판 앞에서 직원에게 캐리어를 건네고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_007", "intermediate", "A", [
    "흰 가운을 입은 남성이 청진기로 환자의 가슴을 진찰하고 있어요.",
    "환자가 흰 가운을 입고 의자에 앉아 진찰하고 있어요.",
    "남성이 침대에 누워 청진기를 직접 사용하고 있어요.",
    "흰 가운 남성이 약장에서 약을 꺼내 환자에게 주고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_007", "advanced", "B", [
    "진료실에서 하늘색 옷을 입은 남성이 흰 가운을 입고 청진기로 환자를 진찰하고 있습니다.",
    "진료실에서 흰 가운을 입은 남성이 검은 회전의자에 앉아 청진기로 하늘색 옷을 입은 남성의 가슴을 진찰하고 있습니다.",
    "흰 가운 남성이 침대에 누워 환자에게 청진기를 건네받고 있습니다.",
    "하늘색 옷 남성이 약장에서 약을 꺼내 흰 가운 남성에게 건네고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_008", "intermediate", "B", [
    "승객이 운전석에 앉아 스마트폰을 보고 있어요.",
    "버스 운전석에서 파란색 셔츠를 입은 남성이 운전대를 잡고 있어요.",
    "여성이 버스 운전대를 잡고 노란 기둥을 향해 서 있어요.",
    "남성이 버스 뒷문에서 카드 단말기를 조작하고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_008", "advanced", "C", [
    "버스 안에서 분홍 가디건 여성이 운전석에 앉아 운전대를 잡고 있습니다.",
    "베이지색 겉옷 남성이 운전석에 앉아 스마트폰을 보고 있습니다.",
    "버스 안에서 파란색 셔츠를 입은 남성이 운전석에 앉아 양손으로 운전대를 잡고 있고, 다른 승객들은 좌석에 앉거나 통로에 서 있습니다.",
    "파란색 셔츠 남성이 통로에서 노란 기둥을 잡고 서 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_009", "intermediate", "C", [
    "식탁에 앉은 사람들이 음식을 직접 냄비에서 덜어 먹고 있어요.",
    "남성이 주방에서 냄비를 들고 식당 밖으로 나가고 있어요.",
    "앞치마를 두른 남성이 식탁 위에 음식이 담긴 냄비를 내려놓고 있어요.",
    "앞치마를 두른 남성이 식탁에서 냄비를 들어 올려 가져가고 있어요.",
  ], "text", "USER_PROVIDED"),
  q("IMG_009", "advanced", "D", [
    "식당에서 손님들이 앞치마를 두르고 식탁 위에 냄비를 내려놓고 있습니다.",
    "남성이 주방에서 냄비를 들고 식당 밖으로 나가고 있습니다.",
    "앞치마를 두른 남성이 식탁에서 냄비를 들어 올려 주방으로 가져가고 있습니다.",
    "식당에서 앞치마를 두른 남성이 손님들이 앉은 목재 식탁 위에 음식이 담긴 냄비를 내려놓고 있습니다.",
  ], "audio", "USER_PROVIDED"),
  q("IMG_010", "intermediate", "D", [
    "여성이 발코니 난간 밖으로 물뿌리개를 던지고 있어요.",
    "여성이 화분을 들어 발코니 안으로 옮기고 있어요.",
    "남성이 발코니에서 여성에게 물뿌리개를 건네주고 있어요.",
    "발코니에서 여성이 흰색 물뿌리개로 화분에 물을 주고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_010", "advanced", "A", [
    "발코니에서 흰색 셔츠 위에 앞치마를 두르고 흰 장갑을 낀 여성이 흰색 물뿌리개로 꽃 핀 화분에 물을 주고 있습니다.",
    "발코니에서 남성이 흰색 물뿌리개로 여성의 화분에 물을 주고 있습니다.",
    "여성이 화분을 들어 발코니 난간 밖으로 내려놓고 있습니다.",
    "여성이 발코니에서 모종삽으로 화분을 파내고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_011", "intermediate", "A", [
    "긴 생머리 여성이 책상 앞에 앉아 펜으로 공책에 글을 쓰고 있어요.",
    "회색 후드티 남성이 공책에 펜으로 글을 쓰고 있어요.",
    "여성이 책장에서 책을 꺼내 읽고 있어요.",
    "남성이 노트북을 닫고 펜을 들고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_011", "advanced", "B", [
    "도서관에서 회색 후드티 남성이 책상 앞에 앉아 펜으로 공책에 글을 쓰고 있습니다.",
    "도서관에서 긴 생머리 여성이 책상 앞에 앉아 펜으로 공책에 글을 쓰고 있고, 뒤편에는 회색 후드티 남성이 앉아 있습니다.",
    "여성이 책장에서 책을 꺼내 펼쳐 읽고 있고 남성이 공책에 쓰고 있습니다.",
    "남성이 노트북을 닫고 여성에게 펜을 건네주고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_012", "intermediate", "B", [
    "남자가 비행기에 올라탄 채 창밖을 바라보고 있어요.",
    "검은 배낭을 멘 남자가 공항에서 창밖의 비행기를 바라보며 서 있어요.",
    "여자가 배낭을 메고 남자에게 여권을 건네고 있어요.",
    "남자가 의자에 앉아 배낭을 정리하고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_012", "advanced", "C", [
    "공항에서 여자가 검은 배낭을 메고 남자에게 여권을 건네주고 있습니다.",
    "남자가 비행기에 올라탄 채 창밖의 활주로를 바라보고 있습니다.",
    "공항 대기석에서 검은 배낭을 멘 남자가 왼손에 여권과 탑승권을 든 채 창밖의 비행기를 바라보며 서 있고, 옆에는 은색 캐리어가 놓여 있습니다.",
    "남자가 대기 의자에 앉아 배낭에서 여권을 꺼내고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_013", "intermediate", "C", [
    "여성이 세탁기 안에서 옷을 꺼내고 있어요.",
    "여성이 건조대에서 옷을 걸어 내리고 있어요.",
    "노란색 긴팔을 입은 여성이 바닥에 앉아 파란색 옷을 개고 있어요.",
    "여성이 바구니를 들고 세탁기 밖으로 나가고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_013", "advanced", "D", [
    "세탁실에서 여성이 흰색 드럼 세탁기 안에서 파란색 옷을 꺼내고 있습니다.",
    "여성이 건조대에서 파란색 옷을 걸어 내리고 바구니에 담고 있습니다.",
    "여성이 바구니를 들고 세탁실 밖으로 나가고 있습니다.",
    "세탁실에서 노란색 긴팔 상의를 입은 여성이 바닥에 앉아 파란색 의류를 양손으로 개고 있고, 뒤편에는 흰색 드럼 세탁기가 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_014", "intermediate", "D", [
    "여성이 냉장고에서 채소를 꺼내 도마에 올려놓고 있어요.",
    "여성이 싱크대에서 접시를 씻고 있어요.",
    "여성이 오븐에서 빵을 꺼내고 있어요.",
    "여성이 가스레인지 위 프라이팬에서 나무 주걱으로 채소를 젓고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_014", "advanced", "A", [
    "주방에서 파란색 앞치마를 두른 여성이 오른손에 나무 주걱을 들고 가스레인지 위 프라이팬의 채소를 젓고 있고, 왼손으로는 판 손잡이를 잡고 있습니다.",
    "주방에서 여성이 냉장고에서 채소를 꺼내 도마 위에 올려놓고 있습니다.",
    "여성이 싱크대에서 접시를 씻고 가스레인지를 끄고 있습니다.",
    "여성이 오븐에서 빵을 꺼내 도마 위 채소와 섞고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_015", "intermediate", "A", [
    "버스 정류장에서 회색 후드티 남성이 손목의 시계를 내려다보고 있어요.",
    "정장 남성이 버스를 운전하며 정류장으로 오고 있어요.",
    "보라색 상의 여성이 횡단보도를 건너고 있어요.",
    "남성이 벤치에 앉아 시계를 풀고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_015", "advanced", "B", [
    "버스 정류장에서 정장 남성이 버스를 운전하며 회색 후드티 남성에게 다가오고 있습니다.",
    "버스 정류장에서 회색 후드티를 입은 남성이 왼쪽 손목의 시계를 내려다보고 있고, 도로 위에는 파란색 버스가 다가오고 있습니다.",
    "보라색 상의 여성이 횡단보도를 건너며 버스를 부르고 있습니다.",
    "회색 후드티 남성이 벤치에 앉아 손목의 시계를 풀고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_016", "intermediate", "B", [
    "어린이가 돗자리에서 일어나 자전거를 타고 있어요.",
    "공원 돗자리에서 여성이 유리병의 주스를 유리잔에 따르고 있어요.",
    "개가 돗자리 위로 올라가 과일을 먹고 있어요.",
    "남성이 분수대에서 물을 떠 돗자리로 가져오고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_016", "advanced", "C", [
    "공원에서 어린이가 돗자리에서 일어나 파란색 자전거를 타고 있습니다.",
    "골든 리트리버가 돗자리 위로 올라가 과일을 먹고 있습니다.",
    "공원 돗자리에서 여성이 유리병에 든 오렌지 주스를 유리잔에 따르고 있고, 옆의 어린이가 과일 그릇에 손을 대고 있으며, 잔디 위에는 골든 리트리버가 앉아 있습니다.",
    "여성이 분수대에서 물을 떠 돗자리로 가져오고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_017", "intermediate", "C", [
    "두 남성이 카페 카운터에서 커피를 만들고 있어요.",
    "여성들이 카운터 안으로 들어가 케이크를 포장하고 있어요.",
    "카페에서 두 여성이 마주 앉아 노트북 화면을 함께 보고 있어요.",
    "한 여성이 혼자 앉아 노트북을 닫고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_017", "advanced", "D", [
    "카페 카운터에서 두 여성이 흰 셔츠와 검은 앞치마를 입고 커피를 만들고 있습니다.",
    "파란색 셔츠 여성이 카운터 안으로 들어가 케이크를 포장하고 있습니다.",
    "한 여성이 혼자 앉아 노트북을 닫고 테이블을 떠나고 있습니다.",
    "카페에서 두 여성이 나무 테이블에 마주 앉아 있고, 파란색 셔츠를 입은 여성이 노트북 화면을 손가락으로 가리키고 있으며, 테이블 위에는 케이크와 커피가 놓여 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_018", "intermediate", "D", [
    "교실에 앉은 아이들이 칠판에 삼각형을 그리고 있어요.",
    "여성이 칠판에서 내려와 책상에 앉아 공책에 글을 쓰고 있어요.",
    "초록색 상의를 입은 아이가 칠판 앞에서 삼각형을 설명하고 있어요.",
    "녹색 칠판 앞에 선 여성이 왼손으로 칠판의 삼각형을 가리키고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_018", "advanced", "A", [
    "교실에서 녹색 칠판 앞에 선 여성이 왼손으로 칠판에 그려진 삼각형을 가리키고 오른손에는 펜을 들고 있습니다.",
    "교실 책상에 앉은 네 명의 아이들이 칠판으로 나와 삼각형을 직접 그리고 있습니다.",
    "여성이 칠판에서 내려와 보라색 상의 아이 옆에 앉아 공책에 연필로 글을 쓰고 있습니다.",
    "초록색 상의를 입은 아이가 칠판 앞에 서서 여성에게 삼각형을 가르쳐 주고 있습니다.",
  ], "audio", "USER_PROVIDED"),
  q("IMG_019", "intermediate", "A", [
    "베이지색 니트를 입은 여성이 빨간 사과를 손에 들고 있어요.",
    "여성이 쇼핑 카트에 빨간 사과를 직접 올려놓고 있어요.",
    "남성이 빨간 사과를 들고 여성에게 건네주고 있어요.",
    "여성이 진열대에서 바나나를 골라 손에 들고 있어요.",
  ], "text", "USER_PROVIDED"),
  q("IMG_019", "advanced", "B", [
    "마트에서 남성이 빨간 사과를 손에 들고 여성이 과자 봉지를 살펴보고 있습니다.",
    "마트에서 베이지색 니트 상의를 입은 여성이 빨간 사과를 손에 들고 있고 왼쪽 진열대에는 여러 종류의 과일이 진열되어 있습니다.",
    "여성이 쇼핑 카트에 담긴 바나나를 꺼내 진열대에 올려놓고 있습니다.",
    "여성이 해산물 코너에서 연어 필레를 손에 들고 살펴보고 있습니다.",
  ], "audio", "USER_PROVIDED"),
  q("IMG_020", "intermediate", "B", [
    "아이가 식탁에서 일어나 주방으로 걸어가고 있어요.",
    "식탁에서 파란색 스웨터를 입은 남성이 국자로 뚝배기에서 음식을 뜨고 있어요.",
    "여성이 냉장고에서 반찬을 꺼내 식탁에 올려놓고 있어요.",
    "남성이 식탁에서 일어나 밥공기를 설거지하고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_020", "advanced", "C", [
    "아이가 식탁에서 일어나 주방 냉장고로 걸어가고 있습니다.",
    "여성이 냉장고에서 반찬을 꺼내 식탁에 올려놓고 있습니다.",
    "식탁에서 파란색 스웨터를 입은 남성이 국자로 검은 뚝배기에서 음식을 뜨고 있고, 노란색 옷을 입은 아이가 젓가락으로 음식을 입으로 가져가며, 여성이 밥공기를 들고 있습니다.",
    "남성이 식탁에서 일어나 밥공기를 싱크대로 가져가 설거지하고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_021", "intermediate", "C", [
    "젊은 남성이 좌석에 앉아 책을 읽고 있어요.",
    "여성이 버스 운전석에 앉아 운전대를 잡고 있어요.",
    "버스에서 보라색 카디건을 입은 노년 여성이 좌석에 앉아 있어요.",
    "정장 남성이 서서 노란 손잡이를 잡고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_021", "advanced", "D", [
    "버스 안에서 젊은 남성이 좌석에 앉아 초록색 책을 읽고 노년 여성이 노란 손잡이를 잡고 서 있습니다.",
    "정장 남성이 버스 운전석에 앉아 운전대를 잡고 있습니다.",
    "노년 여성이 카드 단말기 앞에 서서 교통카드를 찍고 있습니다.",
    "버스 안에서 보라색 카디건과 스카프를 착용한 노년 여성이 왼쪽 좌석에 앉아 있고, 베이지색 셔츠를 입은 젊은 남성이 서서 노란색 손잡이를 잡고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_022", "intermediate", "D", [
    "검은색 앞치마를 두른 여성이 손님 맞은편 의자에 앉아 메뉴판을 읽고 있어요.",
    "남성이 주방에서 나와 여성에게 앞치마를 건네주고 있어요.",
    "여성이 메뉴판을 들고 테이블에서 음식을 가져가고 있어요.",
    "식당에서 앞치마를 두른 여성이 테이블에 음식을 내려놓고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_022", "advanced", "A", [
    "식당에서 검은 앞치마를 두른 여성이 나무 테이블에 음식을 내려놓고 있고, 파란색 셔츠를 입은 남성이 메뉴판을 들고 있으며, 노란색 상의 여성이 젓가락을 들고 있습니다.",
    "식당에서 파란색 셔츠 남성이 앞치마를 두르고 테이블에 음식을 내려놓고 있습니다.",
    "검은색 앞치마를 두른 여성이 손님 맞은편 의자에 앉아 메뉴판을 읽고 있고, 파란색 셔츠를 입은 남성이 테이블에 음식을 내려놓고 있습니다.",
    "남성이 주방에서 나와 여성에게 앞치마를 건네주고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_023", "intermediate", "A", [
    "공항 카운터에서 남색 유니폼을 입은 여성 직원이 여권을 받고 있어요.",
    "남성이 카운터 안으로 들어가 컴퓨터를 조작하고 있어요.",
    "여성 직원이 캐리어를 끌고 카운터 밖으로 나가고 있어요.",
    "승객들이 카운터 위에서 여권을 나눠주고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_023", "advanced", "B", [
    "공항 카운터에서 베이지색 셔츠 남성이 남색 유니폼을 입고 컴퓨터를 조작하고 있습니다.",
    "공항 체크인 카운터에서 남색 유니폼과 스카프를 착용한 여성 직원이 서 있고, 베이지색 셔츠를 입은 남성이 카운터 너머로 여권과 탑승권을 건네고 있으며, 뒤에는 대기 줄이 서 있습니다.",
    "여성 직원이 캐리어를 끌고 카운터 밖으로 나가고 있습니다.",
    "대기 줄의 승객들이 카운터 위에서 여권을 서로 나눠주고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_024", "intermediate", "B", [
    "남성이 사과를 들고 여성에게 건네주고 있어요.",
    "마트에서 여성이 오른손으로 빨간 사과를 하나 들어 올리고 있어요.",
    "여성이 쇼핑 카트를 밀지 않고 빈 손으로 걸어가고 있어요.",
    "남성이 진열대에서 우유를 꺼내 카트에 넣고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_024", "advanced", "C", [
    "마트에서 남성이 빨간 사과를 들어 올리고 여성이 계산대 뒤에서 보고 있습니다.",
    "여성이 쇼핑 카트를 놔두고 빈 손으로 진열대로 걸어가고 있습니다.",
    "마트에서 흰색 긴소매 상의와 청바지를 입은 여성이 금속 쇼핑 카트를 잡고 오른손으로 빨간 사과를 들어 올리고 있고, 녹색 앞치마를 두른 남성이 계산대 뒤에서 보고 있습니다.",
    "녹색 앞치마 남성이 진열대에서 우유를 꺼내 카트에 넣고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_025", "intermediate", "C", [
    "남성이 샤워 부스 안에서 칫솔로 이를 닦고 있어요.",
    "여성이 거울 앞에서 남성의 머리를 빗겨주고 있어요.",
    "거울 앞에서 남성이 파란색 칫솔로 이를 닦고 있어요.",
    "남성이 세면대에서 접시를 씻고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_025", "advanced", "D", [
    "샤워 부스 안에서 남성이 파란색 칫솔로 이를 닦고 있습니다.",
    "여성이 거울 앞에서 남성의 머리를 빗겨주고 있습니다.",
    "남성이 세면대에서 접시를 씻고 치약을 사용하고 있습니다.",
    "욕실 거울 앞에서 흰색 반소매 티셔츠와 하늘색 바지를 입은 남성이 파란색 칫솔로 이를 닦고 있고, 세면대 위에는 치약과 폼식 세정제가 놓여 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_026", "intermediate", "D", [
    "여성이 냉장고에서 채소를 꺼내 싱크대에서 씻고 있어요.",
    "여성이 오븐에서 빵을 꺼내 도마 위에 올려놓고 있어요.",
    "남성이 프라이팬에서 채소를 젓고 여성이 씻고 있어요.",
    "주방에서 여성이 가스레인지 위 프라이팬에서 주걱으로 채소를 젓고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_026", "advanced", "A", [
    "주방에서 베이지색 상의와 앞치마를 입고 포니테일을 묶은 여성이 가스레인지 위 검은 프라이팬에서 나무 주걱으로 채소를 젓고 있고, 옆 도마에는 썰린 파프리카와 오이가 놓여 있습니다.",
    "주방에서 남성이 검은 프라이팬에서 채소를 젓고 여성이 싱크대에서 채소를 씻고 있습니다.",
    "여성이 냉장고에서 채소를 꺼내 도마 위에 올려놓고 썰고 있습니다.",
    "여성이 오븐에서 빵을 꺼내 싱크대에서 씻고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_027", "intermediate", "A", [
    "침대에서 여성이 하늘색 이불을 펴고 있어요.",
    "여성이 침대에 누워 이불을 덮고 있어요.",
    "여성이 옷장에서 옷을 꺼내 입고 있어요.",
    "여성이 창문을 열고 커튼을 걷고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_027", "advanced", "B", [
    "침실에서 여성이 침대에 누워 하늘색 이불을 덮고 있습니다.",
    "침실에서 크림색 상의와 회색 바지를 입은 여성이 나무 침대 위에서 하늘색 이불을 펴고 있고, 머리맡 탁자에는 램프와 시계가 놓여 있습니다.",
    "여성이 열린 옷장에서 옷을 꺼내 입고 있습니다.",
    "여성이 창문을 열고 하늘색 커튼을 걷어내리고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_028", "intermediate", "B", [
    "아이들이 소파 위에서 일어나 뛰고 있어요.",
    "거실에서 성인 두 명과 여자 아이가 흰 소파에 앉아 있어요.",
    "남성이 TV를 켜고 리모컨을 누르고 있어요.",
    "여성이 주방에서 음식을 가져오고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_028", "advanced", "C", [
    "거실에서 아이들이 흰 소파 위에서 일어나 뛰고 있습니다.",
    "녹색 상의 남성이 TV를 켜고 리모컨을 누르고 있습니다.",
    "거실에서 녹색 상의를 입은 남성과 크림색 니트를 입은 여성이 흰 소파에 앉아 있고, 여자 아이는 그 사이에 앉아 있으며, 남자 아이는 노란 방석 위에 앉아 있습니다.",
    "크림색 니트 여성이 주방에서 음식을 가져오고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_029", "intermediate", "C", [
    "여성이 자전거를 타고 인도를 달리고 있어요.",
    "남성이 갈색 쇼핑백을 들고 여성에게 건네주고 있어요.",
    "인도를 걷는 여성이 오른손에 갈색 쇼핑백을 들고 있어요.",
    "여성이 버스를 운전하며 인도 옆을 지나가고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_029", "advanced", "D", [
    "여성이 파란색 자전거를 타고 인도를 달리고 있습니다.",
    "남성이 갈색 쇼핑백을 들고 여성에게 건네주고 있습니다.",
    "여성이 파란색 버스를 운전하며 인도 옆을 지나가고 있습니다.",
    "도심 인도를 따라 걷는 여성이 오른손에 갈색 종이 쇼핑백을 들고 있고, 도로 위에는 파란색 시내버스가 주행 중이며, 보행자 신호등에 초록 불이 켜져 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_030", "intermediate", "A", [
    "하늘색 셔츠를 입은 남성이 사무용 의자에 앉아 모니터를 보며 양손을 키보드 위에 올려놓고 있어요.",
    "남성이 소파에 누워 펼친 책을 읽으며 필기를 하고 있어요.",
    "여성이 서서 책장에서 파일을 꺼내 서류를 정리하고 있어요.",
    "남성이 창문 앞에 서서 블라인드를 올리며 밖을 바라보고 있어요.",
  ], "text", "PILOT"),
  q("IMG_030", "advanced", "C", [
    "남성이 책장 앞에 서서 파일을 꺼내 서류를 정리하고, 창가의 화분에 물을 주고 있습니다.",
    "여성이 관절형 데스크 스탠드를 켜고 소파에 앉아 펼쳐진 책을 읽고 있습니다.",
    "밝은 사무실에서 하늘색 셔츠를 입은 남성이 검은 메쉬 사무용 의자에 앉아 모니터를 바라보며 양손을 키보드 위에 올려놓고 있고, 책상 위에는 머그컵과 서류가 놓여 있습니다.",
    "남성이 블라인드를 내리고 창문에 기대어 검은색 액체가 든 머그컵을 마시고 있습니다.",
  ], "audio", "PILOT"),
  q("IMG_031", "intermediate", "D", [
    "벤치에 앉은 두 사람이 함께 자전거를 타고 있어요.",
    "한 사람이 벤치에서 일어나 자전거를 끌고 가고 있어요.",
    "두 사람이 벤치 위에 서서 책을 읽고 있어요.",
    "야외 벤치에 앉은 두 사람 중 한 명이 노트북을 사용하고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_031", "advanced", "A", [
    "캠퍼스 벤치에 앉은 두 사람 중 한 명은 노트북을 사용하고 다른 한 명은 책을 읽고 있고, 왼쪽에는 검은 배낭을 멘 인물이 자전거를 잡고 서 있습니다.",
    "벤치에 앉은 두 사람이 함께 자전거를 타고 캠퍼스를 달리고 있습니다.",
    "한 사람이 벤치에서 일어나 자전거를 끌고 가고 있습니다.",
    "두 사람이 벤치 위에 서서 책을 읽고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_032", "intermediate", "A", [
    "해변에서 흰 티셔츠 남성이 모래 위를 걷고 있어요.",
    "흰색 티셔츠를 입은 남성이 파라솔을 접어 바다 쪽으로 들고 가고 있어요.",
    "남성이 바다에서 수영을 하고 있어요.",
    "남성이 비치볼을 모래 위에 차고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_032", "advanced", "B", [
    "해변에서 흰색 티셔츠를 입은 남성이 파란색 줄무늬 파라솔을 접어 바다 쪽으로 들고 가고 있습니다.",
    "해변에서 흰색 티셔츠와 파란색 반바지를 입은 남성이 모래 위를 걷고 있고, 파란색 줄무늬 파라솔 아래에서는 밀짚모자를 쓴 사람이 책을 읽고 있습니다.",
    "남성이 바다에서 수영을 하고 있습니다.",
    "남성이 비치볼을 모래 위로 차고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_033", "intermediate", "B", [
    "여성이 벤치에 앉아 남성에게 구두를 신겨주고 있어요.",
    "신발 가게에서 남성이 벤치에 앉아 운동화를 신어보고 있어요.",
    "남성이 선반에서 운동화를 꺼내 가방에 넣고 있어요.",
    "여성이 거울 앞에서 운동화를 벗고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_033", "advanced", "C", [
    "신발 가게에서 여성이 벤치에 앉아 남성에게 구두를 신겨주고 있습니다.",
    "남성이 선반에서 운동화를 꺼내 가방에 넣고 있습니다.",
    "신발 가게에서 녹색 상의와 청바지를 입은 남성이 갈색 벤치에 앉아 오른발에 흰색 운동화를 신어보고 있고, 하늘색 셔츠를 입은 여성이 흰색 운동화를 들고 서 있습니다.",
    "여성이 전신 거울 앞에서 운동화를 벗고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_034", "intermediate", "C", [
    "환자가 안내 데스크 안으로 들어가 컴퓨터를 조작하고 있어요.",
    "의료진이 휠체어를 밀고 복도를 걸어가고 있어요.",
    "병원 안내 데스크에서 의료진이 클립보드에 글을 적고 있어요.",
    "남성이 대기 의자에 앉아 클립보드를 적고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_034", "advanced", "D", [
    "병원 안내 데스크에서 환자가 데스크 안으로 들어가 컴퓨터를 조작하고 있습니다.",
    "의료진이 휠체어를 밀고 복도를 걸어가고 있습니다.",
    "회색 머리 남성이 대기 의자에 앉아 클립보드에 글을 적고 있습니다.",
    "병원 안내 데스크 뒤에서 의료진 복장을 입은 인물이 클립보드에 글을 적고 있고, 데스크 앞에는 회색 머리 남성이 서 있으며, 왼쪽에는 검은색 휠체어가 놓여 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_035", "intermediate", "D", [
    "여성이 마네킹에 옷을 입혀주고 있어요.",
    "남성이 거울 앞에서 가디건을 입어보고 있어요.",
    "여성이 선반에서 청바지를 꺼내 가방에 넣고 있어요.",
    "옷 가게에서 여성이 연한 파란색 가디건을 손에 들고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_035", "advanced", "A", [
    "옷 가게에서 크림색 셔츠와 청바지를 입은 여성이 나무 옷걸이에 걸린 연한 파란색 가디건을 손에 들고 있고, 배경에는 대형 전신 거울이 있습니다.",
    "옷 가게에서 여성이 마네킹에 파란색 가디건을 입혀주고 있습니다.",
    "남성이 전신 거울 앞에서 가디건을 입어보고 있습니다.",
    "여성이 선반에서 청바지를 꺼내 가방에 넣고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_036", "intermediate", "A", [
    "선물 가게에서 여성이 분홍색 선물 상자를 두 손으로 들고 있어요.",
    "여성이 선물 상자를 테이블에서 내려 바구니에 넣고 있어요.",
    "남성이 봉제 인형을 여성에게 건네주고 있어요.",
    "여성이 리본 롤을 풀어 선물 상자를 포장하고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_036", "advanced", "B", [
    "선물 가게에서 여성이 분홍색 상자를 테이블에서 내려 바구니에 넣고 있습니다.",
    "선물 가게에서 흰색 니트와 청바지를 입고 갈색 숄더백을 멘 여성이 분홍색 선물 상자를 두 손으로 들어 올리고 있고, 테이블 위에는 여러 색 리본 상자들이 진열되어 있습니다.",
    "남성이 봉제 인형을 여성에게 건네주고 있습니다.",
    "여성이 리본 롤을 풀어 선물 상자를 직접 포장하고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_037", "intermediate", "B", [
    "여성이 서서 스마트폰을 들고 밖을 바라보고 있어요.",
    "지하철 안에서 갈색 코트를 입은 여성이 좌석에 앉아 스마트폰을 보고 있어요.",
    "남성이 좌석에 앉아 갈색 코트를 입고 있어요.",
    "여성이 통로에서 백팩을 메고 서 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_037", "advanced", "C", [
    "지하철에서 여성이 통로에 서서 스마트폰을 들고 밖을 바라보고 있습니다.",
    "검은색 외투를 입은 남성이 지하철 통로에 서서 손잡이를 잡고 있습니다.",
    "지하철 객실에서 갈색 코트를 입은 여성이 우측 좌석에 앉아 스마트폰을 사용하고 있고, 좌측 전경에는 검은 외투를 입은 남성이 앉아 있으며, 통로에는 백팩을 멘 남성이 서 있습니다.",
    "백팩을 멘 남성이 좌석에 앉아 스마트폰을 사용하고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_038", "intermediate", "C", [
    "손님이 상인에게 비닐봉투를 돌려주고 있어요.",
    "상인이 과일을 직접 먹으며 진열하고 있어요.",
    "전통 시장에서 상인이 손님에게 비닐봉투를 건네고 있어요.",
    "손님이 진열대 위에서 과일을 꺼내 먹고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_038", "advanced", "D", [
    "전통 시장에서 손님이 상인에게 비닐봉투를 돌려주고 있습니다.",
    "상인이 과일을 직접 먹으며 진열대에 올려놓고 있습니다.",
    "손님이 진열대 위에서 과일을 꺼내 먹고 있습니다.",
    "전통 시장에서 왼쪽 가판대의 상인이 손님에게 물건이 담긴 검은색 비닐봉투를 건네고 있고, 오른쪽 채소 가판대에는 대파와 배추가 쌓여 있으며, 천장엔 둥근 전구들이 켜져 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_039", "intermediate", "D", [
    "사람들이 에스컬레이터를 걸어 내려오고 있어요.",
    "여성이 에스컬레이터에서 내려 의류 매장으로 뛰어가고 있어요.",
    "남성이 화장품 진열대를 정리하고 있어요.",
    "백화점에서 에스컬레이터를 타고 위층으로 올라가는 사람들이 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_039", "advanced", "A", [
    "백화점에서 중앙의 에스컬레이터를 타고 여러 사람이 위층으로 올라가고 있고, 왼쪽에는 긴 갈색 머리 여성이 행거의 니트를 살피고 있으며, 오른쪽에서는 남성이 화장품을 보고 있습니다.",
    "백화점에서 사람들이 에스컬레이터를 걸어 내려오고 있습니다.",
    "여성이 에스컬레이터에서 내려 의류 매장으로 뛰어가고 있습니다.",
    "남성이 화장품 진열대를 정리하고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_040", "intermediate", "A", [
    "전자제품 매장에서 남성이 진열된 제품을 바라보며 서 있어요.",
    "남성이 노트북을 들고 계산대로 걸어가고 있어요.",
    "남성이 스마트폰을 꺼내 전시대에 올려놓고 있어요.",
    "남성이 냉장고를 밀어 매장 밖으로 옮기고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_040", "advanced", "B", [
    "전자제품 매장에서 남성이 노트북을 들고 계산대로 걸어가고 있습니다.",
    "전자제품 매장에서 어두운 자켓과 베이지색 바지를 입은 남성이 진열된 제품을 바라보며 서 있고, 왼쪽 벽면에는 자연 풍경 영상이 재생되는 대형 TV들이 설치되어 있습니다.",
    "남성이 스마트폰을 꺼내 전시대에 올려놓고 있습니다.",
    "남성이 은색 냉장고를 밀어 매장 밖으로 옮기고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_041", "intermediate", "B", [
    "두 사람이 책장에서 책을 꺼내 도서 카트에 실고 있어요.",
    "도서관에서 두 사람이 탁자에 앉아 각자 책을 펼쳐놓고 필기하고 있어요.",
    "한 사람이 서가에서 책을 꺼내 탁자에 앉은 사람에게 건네주고 있어요.",
    "두 사람이 탁자에 서서 책을 읽고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_041", "advanced", "C", [
    "도서관에서 두 사람이 책장에서 책을 꺼내 도서 카트에 실고 있습니다.",
    "한 사람이 서가에서 책을 꺼내 탁자에 앉은 사람에게 건네주고 있습니다.",
    "도서관에서 목재 탁자 양옆에 두 사람이 앉아 각자 책과 노트를 펼쳐 필기하고 있고, 탁자 위에는 초록색 갓 스탠드가 켜져 있으며, 배경에는 책이 꽉 찬 책장이 나열되어 있습니다.",
    "두 사람이 탁자에 서서 책을 읽고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_042", "intermediate", "C", [
    "환자가 흰 가운을 입고 의사에게 태블릿을 보여주고 있어요.",
    "간호사가 휠체어를 밀고 병실 밖으로 나가고 있어요.",
    "병원에서 흰 가운을 입은 남성이 태블릿을 들고 환자와 대화하고 있어요.",
    "의사가 침대에 누워 환자와 대화하고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_042", "advanced", "D", [
    "병원에서 환자가 흰 가운을 입고 의사에게 태블릿을 보여주고 있습니다.",
    "간호사가 휠체어를 밀고 병실 밖으로 나가고 있습니다.",
    "의사가 침대에 누워 환자와 대화하고 있습니다.",
    "병원에서 흰 가운을 입은 남성이 손에 든 태블릿으로 휠체어에 앉은 환자와 대화하고 있고, 뒤편 병상에는 환자가 누워 있으며, 파란색 수술복을 입은 여성이 의료 카트 옆에 서 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_043", "intermediate", "D", [
    "선수들이 벤치에 앉아 관중석을 바라보고 있어요.",
    "골대 앞 골키퍼가 공을 차고 있어요.",
    "관중들이 경기장 안으로 뛰어들어 축구를 하고 있어요.",
    "축구 경기장에서 빨간색과 파란색 유니폼 선수들이 경기를 하고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_043", "advanced", "A", [
    "축구 경기장에서 빨간색과 파란색 유니폼을 입은 선수들이 초록색 잔디 위에서 경기를 하고 있고, 측면 벤치에는 주황색 조끼를 입은 선수들이 앉아 있으며, 관중석은 사람들로 가득합니다.",
    "축구 경기장에서 선수들이 벤치에 앉아 관중석을 바라보고 있습니다.",
    "골대 앞 골키퍼가 공을 차고 있습니다.",
    "관중들이 경기장 안으로 뛰어들어 축구를 하고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_044", "intermediate", "C", [
    "흰 유니폼을 입은 선수가 공을 빼앗아 코트 밖으로 달려가고 있어요.",
    "심판이 코트 한가운데서 공을 드리블하며 득점하고 있어요.",
    "빨간 유니폼을 입은 선수가 농구공을 골대 쪽으로 던지고 있어요.",
    "관중이 코트에 뛰어들어 선수 대신 농구공을 잡고 있어요.",
  ], "text", "PILOT"),
  q("IMG_044", "advanced", "B", [
    "빨간 유니폼 선수가 코트 바닥에 주저앉아 공을 놓친 채 심판의 판정을 기다리고 있습니다.",
    "실내 농구 경기장에서 빨간 유니폼을 입은 선수가 농구공을 골대 쪽으로 던지고 있고, 맞은편 흰 유니폼 선수는 한 팔을 들어 슛을 막으려고 합니다.",
    "흰 유니폼 선수가 관중석으로 올라가 빨간 유니폼 선수에게 음료를 건네며 응원하고 있습니다.",
    "심판이 농구공을 들고 골대 밑 파란색 구역에서 직접 슛 연습을 하고 있습니다.",
  ], "audio", "PILOT"),
  q("IMG_045", "intermediate", "A", [
    "우체국 카운터에서 남성이 여성에게 갈색 상자를 건네고 있어요.",
    "여성이 남성에게 갈색 상자를 건네주고 있어요.",
    "남성이 카운터 위에서 상자를 풀어 물건을 꺼내고 있어요.",
    "여성이 우체통에서 상자를 꺼내 남성에게 주고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_045", "advanced", "B", [
    "우체국 카운터에서 여성이 남성에게 갈색 상자를 건네주고 있습니다.",
    "우체국 카운터에서 어두운 재킷을 입은 남성이 하늘색 셔츠 위 남색 조끼를 입은 여성에게 갈색 상자를 건네고 있고, 뒷벽면에는 칸막이 수납장이 나열되어 있습니다.",
    "남성이 카운터 위에서 상자를 풀어 물건을 꺼내고 있습니다.",
    "여성이 빨간 우체통에서 상자를 꺼내 남성에게 주고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_046", "intermediate", "B", [
    "사람이 빨간 트럭 운전석에 앉아 시동을 걸고 있어요.",
    "차고지에서 보호복을 입은 사람이 바닥의 호스를 양손으로 잡고 있어요.",
    "사람이 소화전을 열어 물을 쏘고 있어요.",
    "사람이 선반에서 헬멧을 꺼내 머리에 쓰고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_046", "advanced", "C", [
    "차고지에서 사람이 빨간 트럭 운전석에 앉아 시동을 걸고 있습니다.",
    "사람이 소화전을 열어 물을 쏘고 있습니다.",
    "차고지에서 베이지색 보호복을 입은 사람이 바닥에 놓인 호스를 양손으로 잡고 있고, 오른쪽에는 빨간색 대형 차량의 측면이 있으며, 바닥에는 빨간색 소화전이 있습니다.",
    "사람이 선반에서 헬멧을 꺼내 머리에 쓰고 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_047", "intermediate", "C", [
    "남성이 카운터 안으로 들어가 탑승권을 출력하고 있어요.",
    "여성이 대기 의자에 앉아 탑승권을 확인하고 있어요.",
    "공항 카운터에서 제복을 입은 여성이 남성에게 탑승권을 건네고 있어요.",
    "남성이 캐리어를 카운터 위에 올려놓고 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_047", "advanced", "D", [
    "공항 카운터에서 남성이 카운터 안으로 들어가 탑승권을 출력하고 있습니다.",
    "제복 여성이 대기 의자에 앉아 탑승권을 확인하고 있습니다.",
    "남성이 은색 캐리어를 카운터 위에 올려놓고 있습니다.",
    "공항 체크인 카운터에서 제복을 입은 여성이 카운터 너머로 베이지색 재킷의 남성에게 탑승권을 건네고 있고, 남성은 검은 배낭을 메고 은색 캐리어를 잡고 있으며, 오른쪽 수하물 카트에는 파란 캐리어가 실려 있습니다.",
  ], "audio", "SCENE_FACTS"),
  q("IMG_048", "intermediate", "D", [
    "민원인이 책상 뒤에 앉아 경찰관과 대화하고 있어요.",
    "경찰관이 대기 의자에 앉아 서류를 기다리고 있어요.",
    "민원인이 벽면 게시판에 공고문을 붙이고 있어요.",
    "경찰서에서 남색 제복을 입은 남성이 책상 뒤에 앉아 있어요.",
  ], "text", "SCENE_FACTS"),
  q("IMG_048", "advanced", "A", [
    "경찰서 사무실에서 남색 제복을 입은 남성이 책상 뒤에 앉아 맞은편 사람을 바라보고 있고, 벽면에는 황금색 경찰 표장과 CCTV 모니터가 설치되어 있으며, 오른쪽 선반에는 경찰 장비가 진열되어 있습니다.",
    "경찰서에서 민원인이 책상 뒤에 앉아 경찰관과 대화하고 있습니다.",
    "남색 제복 남성이 대기 의자에 앉아 서류를 기다리고 있습니다.",
    "민원인이 벽면 게시판에 공고문을 붙이고 있습니다.",
  ], "audio", "SCENE_FACTS"),
];

// =============================================================================
// 자동 검증 헬퍼 (import 시 즉시 실행, 런타임 source-of-truth 아님)
// =============================================================================
export interface V6ValidationResult {
  total: number;
  intermediate_count: number;
  advanced_count: number;
  structure_pass: boolean;
  single_answer_pass: boolean;
  duplicate_question_code: number;
  duplicate_image_difficulty: number;
  public_answer_leak: number;
  int_position: { A: number; B: number; C: number; D: number };
  adv_position: { A: number; B: number; C: number; D: number };
  invalid_records: string[];
}

export function validateV6ProductionSeed(seed: V6ProductionRecord[] = V6_PRODUCTION_SEED): V6ValidationResult {
  const invalid: string[] = [];
  const codes = new Set<string>();
  const imageDiff = new Set<string>();
  let dupCode = 0;
  let dupImageDiff = 0;
  let leak = 0;
  const intPos = { A: 0, B: 0, C: 0, D: 0 };
  const advPos = { A: 0, B: 0, C: 0, D: 0 };
  const leakKeys = ["correct_option", "correct_answer", "correct_index", "correct_option_id", "is_correct"];

  let structurePass = true;
  let singleAnswerPass = true;
  let intCount = 0;
  let advCount = 0;

  for (const r of seed) {
    const opts = r.public_payload.options;
    if (!Array.isArray(opts) || opts.length !== 4) { structurePass = false; invalid.push(`${r.question_code}:options_count`); }
    if (new Set(opts).size !== 4) { structurePass = false; invalid.push(`${r.question_code}:unique_options`); }
    const correct = r.secret_answer_payload.correct_option;
    const matches = opts.filter((o) => o === correct).length;
    if (matches !== 1) { singleAnswerPass = false; invalid.push(`${r.question_code}:correct_match_${matches}`); }
    if (matches !== 1) { /* wrong count derived */ }
    if (codes.has(r.question_code)) dupCode++; else codes.add(r.question_code);
    const idKey = `${r.image_code}|${r.difficulty}`;
    if (imageDiff.has(idKey)) dupImageDiff++; else imageDiff.add(idKey);
    // public answer leak
    const pubJson = JSON.stringify(r.public_payload);
    for (const k of leakKeys) if (pubJson.includes(k)) leak++;
    // position
    const idx = opts.indexOf(correct);
    const pos = (["A", "B", "C", "D"] as V6Position[])[idx];
    if (r.difficulty === "intermediate") { intCount++; if (pos) intPos[pos]++; }
    else { advCount++; if (pos) advPos[pos]++; }
  }

  return {
    total: seed.length,
    intermediate_count: intCount,
    advanced_count: advCount,
    structure_pass: structurePass,
    single_answer_pass: singleAnswerPass,
    duplicate_question_code: dupCode,
    duplicate_image_difficulty: dupImageDiff,
    public_answer_leak: leak,
    int_position: intPos,
    adv_position: advPos,
    invalid_records: invalid,
  };
}