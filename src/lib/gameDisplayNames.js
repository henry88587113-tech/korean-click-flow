/**
 * 게임 표시명 다국어 매핑(단일 소스).
 * 내부 game key(typing, fill_blank 등)는 절대 변경하지 않고,
 * 화면에 보이는 게임 이름 문자열만 t() 키로 변환한다.
 * 기존 game.catalog.<code>.name 키가 있는 게임은 그 키를 재사용하고,
 * 나머지(verb_typing 등)는 이번에 추가한 같은 구조의 키를 사용한다.
 */
export const GAME_NAME_KEYS = {
  typing: "game.catalog.typing.name",
  fill_blank: "game.catalog.fill_blank.name",
  sentence_order: "game.catalog.sentence_order.name",
  tikitaka: "game.catalog.tikitaka.name",
  listening: "game.catalog.listening.name",
  listening_dictation: "game.catalog.listening_dictation.name",
  image_word_typing: "game.catalog.image_word_typing.name",
  wrong_sentence: "game.catalog.wrong_sentence.name",
  card_flip: "game.catalog.card_flip.name",
  spelling: "game.catalog.spelling.name",
  image_click: "game.catalog.image_click.name",
  word_rush: "game.catalog.word_rush.name",
  verb_typing: "game.catalog.verb_typing.name",
  sentence_transform: "game.catalog.sentence_transform.name",
  word_match: "game.catalog.word_match.name",
  word_puzzle: "game.catalog.word_puzzle.name",
  sentence_chain_ai: "game.catalog.sentence_chain_ai.name",
  topik_exam: "game.catalog.topik_exam.name",
  initial_consonant_ai: "game.catalog.initial_consonant_ai.name",
  word_defense: "game.catalog.word_defense.name",
};

export function getGameNameKey(code) {
  return GAME_NAME_KEYS[code] || null;
}