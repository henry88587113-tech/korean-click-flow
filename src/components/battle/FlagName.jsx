import React from 'react';
import { normalizeBattleFlag } from '@/lib/battleFlags.js';

/**
 * FlagName — 학생 이름 앞에 국적 국기 이모지를 붙여 보여 준다 (#38135).
 * 국기가 없으면 이름만 보여 준다(옛 참가자·fallback).
 * 국기 글자만 전용 이모지 글꼴(.kcf-flag)로 그려, 글꼴에 따라 국기가 두 글자(KR)로
 * 깨져 보이던 문제를 줄인다.
 */
export default function FlagName({ flag, name }) {
  const f = normalizeBattleFlag(flag);
  return (
    <>
      {f ? (
        <>
          <span className="kcf-flag" aria-hidden="true">{f}</span>
          {' '}
        </>
      ) : null}
      {name}
    </>
  );
}

const FLAG_PAIR = /([\u{1F1E6}-\u{1F1FF}]{2})/gu;
const IS_FLAG_PAIR = /^[\u{1F1E6}-\u{1F1FF}]{2}$/u;

/** 티커처럼 한 줄 문자열 안에 섞인 국기 이모지만 골라 전용 글꼴로 감싼다 */
export function FlagText({ text }) {
  const parts = String(text ?? '').split(FLAG_PAIR);
  return (
    <>
      {parts.map((part, i) => (IS_FLAG_PAIR.test(part)
        ? <span key={i} className="kcf-flag">{part}</span>
        : <React.Fragment key={i}>{part}</React.Fragment>))}
    </>
  );
}
