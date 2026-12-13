/**
 * ensureSeed.js — 샘플 데이터를 앱 실행 중 한 번만 넣는다.
 * (여러 페이지가 동시에 불러도 중복 생성되지 않도록 모듈 변수로 막는다)
 */
import { isSeeded, seedDemoData } from './seed';

let attempted = false;

export function ensureSeedOnce() {
  if (attempted) return false;
  attempted = true;
  try {
    if (isSeeded()) return false;
    return seedDemoData();
  } catch (e) {
    return false;
  }
}
