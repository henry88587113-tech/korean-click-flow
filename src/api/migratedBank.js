/**
 * migratedBank.js — 구버전(Base44)에서 이식한 대용량 문제 풀을 필요할 때만 받아 온다.
 *
 * - public/content/kcf-bank/<key>.json (빌드 산출물, public/ 정적 파일)
 * - 첫 호출 때 fetch → questions.js 의 registerMigratedBank 로 등록 → 이후 메모리 캐시.
 * - 파일이 없거나 네트워크가 실패하면 조용히 false 를 돌려주고, 기존 banks.json 시드로 동작한다.
 */
import { registerMigratedBank, getMigratedBank } from './questions';

const loaded = new Set();
const inflight = {};

/** 게임 타입·난이도 → 이식 문제 풀 파일 키 */
export function bankKeyForGame(gameType, level = 'beginner') {
  const gt = String(gameType || 'typing').toLowerCase();
  const lv = String(level || 'beginner').toLowerCase();
  switch (gt) {
    case 'typing':
      return 'typing';
    case 'verb_typing':
      return 'verb_typing';
    case 'fill_blank':
      return 'fill_blank';
    case 'sentence_order':
      return 'sentence_order';
    case 'tikitaka':
      return 'tikitaka';
    case 'listening':
      return 'listening';
    case 'listening_dictation':
      return 'listening_dictation';
    case 'wrong_sentence':
      return 'wrong_sentence';
    case 'image_word_typing':
      return lv === 'intermediate' || lv === 'advanced' ? 'v6_choice' : 'image_word_typing';
    case 'sentence_transform':
      return 'sentence_transform';
    case 'word_match':
      return 'word_match';
    case 'word_puzzle':
      return 'word_puzzle';
    default:
      return gt;
  }
}

export async function ensureBankKey(key) {
  if (!key) return false;
  if (loaded.has(key)) return true;
  if (getMigratedBank(key)) {
    loaded.add(key);
    return true;
  }
  if (inflight[key]) return inflight[key];
  if (typeof document === 'undefined' || typeof fetch !== 'function') return false;

  inflight[key] = (async () => {
    try {
      const url = new URL(`content/kcf-bank/${key}.json`, document.baseURI).toString();
      const res = await fetch(url);
      if (!res || !res.ok) return false;
      const data = await res.json();
      registerMigratedBank(key, data);
      loaded.add(key);
      return true;
    } catch (e) {
      return false;
    } finally {
      delete inflight[key];
    }
  })();
  return inflight[key];
}

export async function ensureMigratedBank(gameType, level = 'beginner') {
  return ensureBankKey(bankKeyForGame(gameType, level));
}
