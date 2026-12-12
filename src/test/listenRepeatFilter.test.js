import { describe, it, expect } from "vitest";
import {
  stripLeadingNumberAndNoise,
  endsSentence,
  isMetaLine,
  isPracticeCandidate,
  buildPracticeSentences,
  extractRepeatTraining,
  extractTextbookExamples,
  cleanSentence,
  resplitEditedText,
} from "@/lib/listenRepeatFilter";

describe("stripLeadingNumberAndNoise — 문제번호/기호 제거", () => {
  const variants = [
    "1 오늘 날씨가 따뜻하면 좋겠어요.",
    "① 오늘 날씨가 따뜻하면 좋겠어요.",
    "(1) 오늘 날씨가 따뜻하면 좋겠어요.",
    "1. 오늘 날씨가 따뜻하면 좋겠어요.",
    "01 오늘 날씨가 따뜻하면 좋겠어요.",
  ];
  it.each(variants)("%s → 번호 없는 문장", (v) => {
    expect(stripLeadingNumberAndNoise(v)).toBe("오늘 날씨가 따뜻하면 좋겠어요.");
  });

  it("OCR 기호 노이즈(@》, 850))를 앞쪽에서 제거한다", () => {
    expect(stripLeadingNumberAndNoise("@》 주말에 가족을 만나면 좋겠어요.")).toBe(
      "주말에 가족을 만나면 좋겠어요."
    );
    expect(stripLeadingNumberAndNoise("850) 건강이 빨리 회복되면 좋겠어요.")).toBe(
      "건강이 빨리 회복되면 좋겠어요."
    );
  });

  it("본문에 붙은 숫자는 보존한다(공백 없이 붙은 경우)", () => {
    expect(stripLeadingNumberAndNoise("3명이 같이 왔어요.")).toBe("3명이 같이 왔어요.");
  });
});

describe("endsSentence — 종결 표현", () => {
  it("문장부호 누락에도 종결 어미로 판정한다", () => {
    expect(endsSentence("오늘 날씨가 따뜻하면 좋겠어요")).toBe(true);
    expect(endsSentence("잘 부탁드립니다")).toBe(true);
    expect(endsSentence("내일 늦지 않게 일어나면 좋겠어요.")).toBe(true);
    expect(endsSentence("친구가 제 말을")).toBe(false);
  });
});

describe("isMetaLine — 제목/설명/미션/페이지번호 제외", () => {
  it.each([
    "말문클릭",
    "한국어 중급 3권",
    "패턴 06",
    "반복 훈련",
    "문장을 바꿔 말해 보세요",
    "이렇게 연습해요",
    "말하기 미션",
    "내 바람을 바꿔서 3문장 말해 보세요.",
    "p.14",
    "p.28",
  ])("%s → 제외 대상", (line) => {
    expect(isMetaLine(line)).toBe(true);
  });

  it("제목 문구가 들어 있어도 종결 어미가 있는 연습문장은 살린다", () => {
    expect(isMetaLine("한국어 중급 3권을 샀어요.")).toBe(false);
  });
});

describe("isPracticeCandidate — 후보 규칙", () => {
  it("짧은 조각/노이즈/기호 위주 줄은 후보가 아니다", () => {
    expect(isPracticeCandidate("안녕")).toBe(false);
    expect(isPracticeCandidate("9008")).toBe(false);
    expect(isPracticeCandidate("603,")).toBe(false);
    expect(isPracticeCandidate("***")).toBe(false);
    expect(isPracticeCandidate("@》")).toBe(false);
  });

  it("종결 어미가 있는 정상 문장은 후보다", () => {
    expect(isPracticeCandidate("맛있는 저녁을 같이 먹으면 좋겠어요.")).toBe(true);
    expect(isPracticeCandidate("잘 부탁드립니다")).toBe(true);
  });
});

describe("buildPracticeSentences — 전체 파이프라인", () => {
  // F-1A §11: 실제 업로드 이미지 기준 기대 결과 10문장
  const RAW = [
    "말문클릭",
    "한국어 중급 3권",
    "패턴 06",
    "문장을 바꿔 말해 보세요",
    "이렇게 연습해요",
    "1 오늘 날씨가 따뜻하면 좋겠어요.",
    "2 버스를 빨리 타면 좋겠어요.",
    "3 주말에 가족을 만나면 좋겠어요.",
    "4 한국어 발음이 더 좋아지면 좋겠어요.",
    "5 숙제를 일찍 끝내면 좋겠어요.",
    "@》6 친구가 제 말을",
    "잘 이해하면 좋겠어요.",
    "7 다음 달에 여행을 가면 좋겠어요.",
    "8 건강이 빨리 회복되면 좋겠어요.",
    "9 내일 늦지 않게 일어나면 좋겠어요.",
    "9008",
    "603,",
    "10 맛있는 저녁을 같이 먹으면 좋겠어요.",
    "말하기 미션",
    "내 바람을 바꿔서 3문장 말해 보세요.",
    "p.14",
  ].join("\n");

  it("학습 문장 10개만 남기고 번호·제목·노이즈를 제거한다", () => {
    expect(buildPracticeSentences(RAW)).toEqual([
      "오늘 날씨가 따뜻하면 좋겠어요.",
      "버스를 빨리 타면 좋겠어요.",
      "주말에 가족을 만나면 좋겠어요.",
      "한국어 발음이 더 좋아지면 좋겠어요.",
      "숙제를 일찍 끝내면 좋겠어요.",
      "친구가 제 말을 잘 이해하면 좋겠어요.",
      "다음 달에 여행을 가면 좋겠어요.",
      "건강이 빨리 회복되면 좋겠어요.",
      "내일 늦지 않게 일어나면 좋겠어요.",
      "맛있는 저녁을 같이 먹으면 좋겠어요.",
    ]);
  });

  it("서로 다른 두 문제(번호 경계)를 잘못 합치지 않는다", () => {
    const raw = ["1 친구가 제 말을", "2 잘 이해하면 좋겠어요."].join("\n");
    const result = buildPracticeSentences(raw);
    // 번호 경계에서는 병합하지 않는다(보수적).
    expect(result.join(" ")).not.toContain("제 말을 잘 이해하면");
  });

  it("한국어+영어 자료에서 한국어만 학습문장으로 사용한다", () => {
    const raw = [
      "I'm looking forward to seeing you.",
      "당신을 만나는 것이 기대돼요.",
    ].join("\n");
    expect(buildPracticeSentences(raw)).toEqual(["당신을 만나는 것이 기대돼요."]);
  });

  it("TTS 대상 문장에 번호·제목·페이지번호가 절대 포함되지 않는다", () => {
    const result = buildPracticeSentences(RAW);
    for (const s of result) {
      expect(/^\d/.test(s)).toBe(false);
      expect(s).not.toMatch(/말문클릭|패턴|미션|p\.\d/);
    }
  });
});

describe("buildPracticeSentences — F-1B 실제 OCR RAW 쓰레기 차단", () => {
  // 실제 업로드 이미지에서 잘못 통과했던 RAW 줄을 그대로 fixture로 사용한다.
  const RAW_F1B = [
    "말문클릭",
    "한국어 중급 3권",
    "패턴 06",
    "거 전이 입 습운 헤턴06 -아/이본적이었어요 ...",
    "경험을 말해요 ... 이를) 이 표현은 지금까지 해 본 경험이 있는지 ...",
    "8&6009- > 수",
    "여러분이 해 본 경험은 무엇인가요? &소@",
    "-아/어 본 적이 있어요'로 3문장 말해 보세요.",
    "100140니대 _ 0.08.",
    "1 저는 김치를 만들어 본 적이 있어요.",
    "2 친구는 제주도에 가 본 적이 있어요.",
    "3 저는 한국 드라마를 자막 없이 본 적이 있어요.",
    "4 엄마는 한복을 입어 본 적이 있어요.",
    "5 우리는 밤기차를 타 본 적이 있어요.",
    "6 저는 한국 친구와 같이 요리해 본 적이 있어요.",
    "7 동생은 바다에서 수영해 본 적이 있어요.",
    "8 친구는 떡볶이를 직접 만들어 본 적이 있어요.",
    "9 저는 외국인에게 길을 설명해 본 적이 있어요.",
    "10 우리는 전통시장에서 물건을 사 본 적이 있어요.",
    "p.14",
  ].join("\n");

  const EXPECTED_10 = [
    "저는 김치를 만들어 본 적이 있어요.",
    "친구는 제주도에 가 본 적이 있어요.",
    "저는 한국 드라마를 자막 없이 본 적이 있어요.",
    "엄마는 한복을 입어 본 적이 있어요.",
    "우리는 밤기차를 타 본 적이 있어요.",
    "저는 한국 친구와 같이 요리해 본 적이 있어요.",
    "동생은 바다에서 수영해 본 적이 있어요.",
    "친구는 떡볶이를 직접 만들어 본 적이 있어요.",
    "저는 외국인에게 길을 설명해 본 적이 있어요.",
    "우리는 전통시장에서 물건을 사 본 적이 있어요.",
  ];

  it("정상 예문 10개만 채택하고 쓰레기·제목·설명·미션을 전부 제거한다", () => {
    expect(buildPracticeSentences(RAW_F1B)).toEqual(EXPECTED_10);
  });

  it("전체재생 첫 문장은 첫 번째 예문이다", () => {
    expect(buildPracticeSentences(RAW_F1B)[0]).toBe("저는 김치를 만들어 본 적이 있어요.");
  });

  it("TTS 대상 문장에 번호·노이즈·지시문이 절대 남지 않는다", () => {
    for (const s of buildPracticeSentences(RAW_F1B)) {
      expect(/^\d/.test(s)).toBe(false);
      expect(s).not.toMatch(/[@&\\\/<>|{}[\]]|미션|말해 보세요|여러분|무엇인가요|패턴|말문클릭/);
    }
  });

  it("잘못 통과했던 쓰레기 줄은 개별 후보 판정에서도 거부된다", () => {
    for (const junk of [
      "거 전이 입 습운 헤턴06 -아/이본적이었어요 ...",
      "경험을 말해요 ... 이를) 이 표현은 지금까지 해 본 경험이 있는지 ...",
      "8&6009- > 수",
      "여러분이 해 본 경험은 무엇인가요? &소@",
      "-아/어 본 적이 있어요'로 3문장 말해 보세요.",
      "100140니대 _ 0.08.",
      "1136 69 03109 11701.",
    ]) {
      expect(isPracticeCandidate(junk)).toBe(false);
    }
  });

  it("종결 어미가 명확하면 마침표가 없어도 채택한다", () => {
    expect(isPracticeCandidate("친구는 제주도에 가 본 적이 있어요")).toBe(true);
    expect(isPracticeCandidate("오늘은 집에서 쉬고 싶습니다")).toBe(true);
  });

  it("숫자·기호가 섞인 문장은 제외하고 정상 예문은 유지한다", () => {
    expect(isPracticeCandidate("1136 69 03109 11701.")).toBe(false);
    expect(isPracticeCandidate("친구는 제주도에 가 본 적이 있어요.")).toBe(true);
  });
});

describe("extractRepeatTraining — 말문클릭 교재 반복훈련 영역", () => {
  const TRAINING_RAW = [
    "말문클릭",
    "한국어 중급 3권",
    "패턴 06",
    "문장을 바꿔 말해 보세요",
    "이렇게 연습해요",
    "반복 훈련",
    "1 친구가 도와준 덕분에 숙제를 빨리 끝냈어요.",
    "2 저는 한국 친구와 같이 요리해 본 적이 있어요.",
    "3 동생은 바다에서",
    "수영해 본 적이 있어요.",
    "@》4 우리는 밤기차를 타 본 적이 있어요.",
    "5 저는 외국인에게 길을 설명해 본 적이 있어요.",
    "8&6009- > 수",
    "100140니대 _ 0.08.",
    "6 우리는 전통시장에서 물건을 사 본 적이 있어요.",
    "말하기 미션",
    "내 바람을 바꿔서 3문장 말해 보세요.",
    "여러분이 해 본 경험은 무엇인가요? &소@",
    "p.14",
  ].join("\n");

  it("반복 훈련 영역을 탐지하고 번호 예문만 추출한다", () => {
    const result = extractRepeatTraining(TRAINING_RAW);
    expect(result.found).toBe(true);
    expect(result.sentences).toEqual([
      "친구가 도와준 덕분에 숙제를 빨리 끝냈어요.",
      "저는 한국 친구와 같이 요리해 본 적이 있어요.",
      "동생은 바다에서 수영해 본 적이 있어요.",
      "우리는 밤기차를 타 본 적이 있어요.",
      "저는 외국인에게 길을 설명해 본 적이 있어요.",
      "우리는 전통시장에서 물건을 사 본 적이 있어요.",
    ]);
  });

  it("TTS 첫 문장이 실제 1번 예문이며 번호가 없다", () => {
    const result = extractRepeatTraining(TRAINING_RAW);
    expect(result.sentences[0]).toBe("친구가 도와준 덕분에 숙제를 빨리 끝냈어요.");
    for (const s of result.sentences) {
      expect(/^\d/.test(s)).toBe(false);
      expect(s).not.toMatch(/말문클릭|패턴|미션|연습해요|보세요|여러분/);
    }
  });

  it("말하기 미션 이전에서 수집을 종료한다", () => {
    const result = extractRepeatTraining(TRAINING_RAW);
    for (const s of result.sentences) {
      expect(s).not.toContain("바람");
      expect(s).not.toContain("경험");
    }
  });

  it.each(["반복훈련13", "반복 훈련 13", "반복 훈련"])(
    "OCR 변형 %s 제목도 탐지한다",
    (title) => {
      const raw = TRAINING_RAW.replace("반복 훈련\n", `${title}\n`);
      expect(extractRepeatTraining(raw).found).toBe(true);
    }
  );

  it("번호 기호 변형(①, (1), 1.)도 예문 시작점으로 인정한다", () => {
    const raw = [
      "반복 훈련",
      "① 친구는 제주도에 가 본 적이 있어요.",
      "(2) 엄마는 한복을 입어 본 적이 있어요.",
      "3. 우리는 밤기차를 타 본 적이 있어요.",
      "말하기 미션",
    ].join("\n");
    expect(extractRepeatTraining(raw).sentences).toEqual([
      "친구는 제주도에 가 본 적이 있어요.",
      "엄마는 한복을 입어 본 적이 있어요.",
      "우리는 밤기차를 타 본 적이 있어요.",
    ]);
  });

  it("반복 훈련 영역이 없으면 found=false를 반환한다", () => {
    const raw = ["한국어 중급 3권", "문장을 바꿔 말해 보세요", "1 오늘 날씨가 좋아요."].join("\n");
    const result = extractRepeatTraining(raw);
    expect(result.found).toBe(false);
    expect(result.sentences).toEqual([]);
  });
});

describe("extractRepeatTraining — F-1C TYPE B 일반 패턴 페이지", () => {
  const PATTERN_08_RAW = [
    "말문클릭",
    "MALMOONCLICK",
    "패턴 08",
    "-기 위해서",
    "이렇게 사용해요!",
    "1 저는 건강해지기 위해서 매일 걸어요.",
    "I walk every day to become healthier.",
    "2 엄마는 돈을 아끼기 위해서 도시락을 싸요.",
    "My mom packs lunch to save money.",
    "3 저는 한국어를 잘하기 위해서 큰 소리로 읽어요.",
    "4 저는 밥을 먹는 동안 유튜브를 봐요.",
    "I watch YouTube while I eat.",
    "5 저는 실수를 줄이기 위해서 매일 복습해요.",
    "6 우리는 시간을 아끼기 위해서 지하철을 타요.",
    "7 동생은 피부를 위해서 물을 많이 마셔요.",
    "8 친구는 유학을 가기 위해서 토익을 공부해요.",
    "9 저는 아침에 일찍 일어나기 위해서 알람을 세 개 맞춰요.",
    "10 저는 더 자신 있게 말하기 위해서 매일 3문장씩 연습해요.",
    "말하기 미션",
    "매일 3문장씩 말해 보세요.",
    "p.10",
  ].join("\n");

  it("반복 훈련이 없어도 번호 1~10 블록 + 말하기 미션을 인정한다", () => {
    const result = extractRepeatTraining(PATTERN_08_RAW);
    expect(result.found).toBe(true);
    expect(result.sentences[0]).toBe("저는 건강해지기 위해서 매일 걸어요.");
    expect(result.sentences[9]).toBe(
      "저는 더 자신 있게 말하기 위해서 매일 3문장씩 연습해요."
    );
    expect(result.sentences.length).toBe(10);
  });

  it("영어 번역·패턴 제목·문법 제목·설명·미션·페이지번호를 절대 포함하지 않는다", () => {
    const result = extractRepeatTraining(PATTERN_08_RAW);
    for (const s of result.sentences) {
      expect(s).not.toMatch(/[A-Za-z]/);
      expect(s).not.toMatch(/패턴|위해서$|사용해요|미션|보세요|MALMOON|p\./);
    }
    expect(result.sentences.join(" ")).not.toContain("동작을 연결");
  });

  it("TTS 첫 문장은 1번 예문이며 번호가 없다", () => {
    const result = extractRepeatTraining(PATTERN_08_RAW);
    expect(/^\d/.test(result.sentences[0])).toBe(false);
  });

  it("번호 기호 변형(①, (10), 10.)도 인정한다", () => {
    const raw = [
      "패턴 01",
      "-는 동안",
      "이렇게 사용해요!",
      "① 저는 밥을 먹는 동안 유튜브를 봐요.",
      "(2) 엄마는 청소하는 동안 음악을 들어요.",
      "3. 저는 버스를 타는 동안 책을 읽어요.",
      "⑩ 저는 자기 전에 일기를 쓰는 동안 차를 마셔요.",
      "말하기 미션",
    ].join("\n");
    const result = extractRepeatTraining(raw);
    expect(result.found).toBe(true);
    expect(result.sentences[0]).toBe("저는 밥을 먹는 동안 유튜브를 봐요.");
    expect(result.sentences[3]).toBe("저는 자기 전에 일기를 쓰는 동안 차를 마셔요.");
  });

  it("번호 1이 없거나 말하기 미션이 없는 페이지는 found=false다", () => {
    const noOne = [
      "패턴 08",
      "이렇게 사용해요!",
      "2 엄마는 돈을 아끼기 위해서 도시락을 싸요.",
      "말하기 미션",
    ].join("\n");
    expect(extractRepeatTraining(noOne).found).toBe(false);
    const noMission = [
      "패턴 08",
      "이렇게 사용해요!",
      "1 저는 건강해지기 위해서 매일 걸어요.",
      "2 엄마는 돈을 아끼기 위해서 도시락을 싸요.",
    ].join("\n");
    expect(extractRepeatTraining(noMission).found).toBe(false);
  });

  it("TYPE A와 TYPE B 파일의 예문을 업로드 순서대로 합친다", () => {
    const typeA = extractRepeatTraining(
      [
        "말문클릭",
        "반복 훈련",
        "1 친구가 도와준 덕분에 숙제를 빨리 끝냈어요.",
        "2 저는 한국 친구와 같이 요리해 본 적이 있어요.",
        "말하기 미션",
      ].join("\n")
    );
    const typeB = extractRepeatTraining(PATTERN_08_RAW);
    expect(typeA.found).toBe(true);
    expect(typeB.found).toBe(true);
    const combined = [...typeA.sentences, ...typeB.sentences];
    expect(combined[0]).toBe("친구가 도와준 덕분에 숙제를 빨리 끝냈어요.");
    expect(combined[2]).toBe("저는 건강해지기 위해서 매일 걸어요.");
    expect(combined.length).toBe(12);
  });
});

describe("extractTextbookExamples — F-1D crop 영역 구조 무관 추출", () => {
  // 중앙 예문영역 crop OCR 결과 시뮬레이션:
  // 구조 제목(반복 훈련/말하기 미션/패턴)은 crop으로 이미 제거되었거나
  // OCR이 깨뜨려 없다고 가정한다.
  const CROP_RAW = [
    "1 저는 밥을 먹는 동안 유튜브를 봐요.",
    "I watch YouTube while I eat.",
    "2 엄마는 청소하는 동안 음악을 들어요.",
    "My mom listens to music while she cleans.",
    "3 저는 버스를 타는 동안 책을 읽어요.",
    "동생은 자전거를 타는 동안",
    "노래를 불러요.",
    "1234",
    "@》#",
    "MALMOONCLICK",
    "p.10",
    "저는 매일 저녁 산책을 해요",
  ].join("\n");

  it("구조 표식 없이도 한국어 예문을 추출한다", () => {
    expect(extractTextbookExamples(CROP_RAW)).toEqual([
      "저는 밥을 먹는 동안 유튜브를 봐요.",
      "엄마는 청소하는 동안 음악을 들어요.",
      "저는 버스를 타는 동안 책을 읽어요.",
      "동생은 자전거를 타는 동안 노래를 불러요.",
      "저는 매일 저녁 산책을 해요",
    ]);
  });

  it("영어 번역·숫자·기호·짧은 조각·페이지번호를 제외한다", () => {
    const result = extractTextbookExamples(CROP_RAW);
    for (const s of result) {
      expect(s).not.toMatch(/[A-Za-z]/);
      expect(s).not.toMatch(/^\d/);
      expect(s).not.toMatch(/MALMOON|^p\./);
    }
  });

  it("번호 형식 변형(①, (1), 1., 01)도 모두 제거한다", () => {
    const raw = [
      "① 저는 밥을 먹는 동안 유튜브를 봐요.",
      "(2) 엄마는 청소하는 동안 음악을 들어요.",
      "3. 저는 버스를 타는 동안 책을 읽어요.",
      "01 동생은 자전거를 타는 동안 노래를 불러요.",
    ].join("\n");
    expect(extractTextbookExamples(raw)).toEqual([
      "저는 밥을 먹는 동안 유튜브를 봐요.",
      "엄마는 청소하는 동안 음악을 들어요.",
      "저는 버스를 타는 동안 책을 읽어요.",
      "동생은 자전거를 타는 동안 노래를 불러요.",
    ]);
  });

  it("한국어 예문이 0개면 빈 배열을 반환한다", () => {
    expect(extractTextbookExamples("I walk every day.\n1234\np.10")).toEqual([]);
  });

  it("숫자 전용 줄과 노이즈가 섞여도 정상 문장은 살린다", () => {
    const raw = ["8&6009- > 수", "저는 건강해지기 위해서 매일 걸어요."].join("\n");
    expect(extractTextbookExamples(raw)).toEqual(["저는 건강해지기 위해서 매일 걸어요."]);
  });
});

describe("cleanSentence — F-1D 음성 정제(종결 경계 꼬리 제거)", () => {
  it.each([
    ["@# 저는 떡볶이를 먹고 있어요.    o 우월", "저는 떡볶이를 먹고 있어요."],
    ["@3 저는 햄버거를 먹을 거예요.    6 5니", "저는 햄버거를 먹을 거예요."],
    ["6) 저는 피자를 먹었어요.    % 스토", "저는 피자를 먹었어요."],
    ["63) 저는 라면을 먹고 있어요.    ` 2", "저는 라면을 먹고 있어요."],
    ["63) 아버지는 비빔밥을 먹을 거예요.    고205", "아버지는 비빔밥을 먹을 거예요."],
  ])("%s → %s", (raw, expected) => {
    expect(cleanSentence(raw)).toBe(expected);
  });

  it("문장 본문 내부의 정상 숫자는 보존한다", () => {
    expect(cleanSentence("3명이 같이 왔어요. o 우월")).toBe("3명이 같이 왔어요.");
  });

  it("문장부호 없이 종결 어미로 끝나도 꼬리를 제거한다", () => {
    expect(cleanSentence("저는 매일 산책을 해요 o 우월")).toBe("저는 매일 산책을 해요");
  });

  it("종결 뒤 실제로 이어진 문장은 보존한다", () => {
    expect(cleanSentence("저는 학생이에요. 그리고 한국어를 열심히 공부해요.")).toBe(
      "저는 학생이에요. 그리고 한국어를 열심히 공부해요."
    );
  });

  it("extractTextbookExamples에서도 꼬리가 제거된 문장만 남는다", () => {
    const raw = [
      "@# 저는 떡볶이를 먹고 있어요.    o 우월",
      "@3 저는 햄버거를 먹을 거예요.    6 5니",
      "6) 저는 피자를 먹었어요.    % 스토",
      "63) 저는 라면을 먹고 있어요.    ` 2",
      "63) 아버지는 비빔밥을 먹을 거예요.    고205",
    ].join("\n");
    expect(extractTextbookExamples(raw)).toEqual([
      "저는 떡볶이를 먹고 있어요.",
      "저는 햄버거를 먹을 거예요.",
      "저는 피자를 먹었어요.",
      "저는 라면을 먹고 있어요.",
      "아버지는 비빔밥을 먹을 거예요.",
    ]);
  });

  it("resplitEditedText 후에도 각 문장이 cleanSentence로 정제된다", () => {
    expect(resplitEditedText("@# 저는 떡볶이를 먹고 있어요.    o 우월")).toEqual([
      "저는 떡볶이를 먹고 있어요.",
    ]);
  });
});

describe("resplitEditedText — 학생 수정 텍스트 재분리", () => {
  it("번호를 제거하고 문장을 유지한다", () => {
    expect(
      resplitEditedText("1 오늘 날씨가 따뜻하면 좋겠어요.\n2 버스를 빨리 타면 좋겠어요.")
    ).toEqual(["오늘 날씨가 따뜻하면 좋겠어요.", "버스를 빨리 타면 좋겠어요."]);
  });

  it("학생이 직접 입력한 짧은 문장도 삭제하지 않는다", () => {
    expect(resplitEditedText("안녕하세요.\n반갑습니다.")).toEqual([
      "안녕하세요.",
      "반갑습니다.",
    ]);
  });
});