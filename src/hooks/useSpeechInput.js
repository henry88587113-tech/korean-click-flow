import { useCallback, useEffect, useRef, useState } from 'react';
import { startSpeechSession, micHintKey } from '@/lib/speechInput';

/**
 * 🎤 마이크 버튼 1개를 위한 훅 — 누르면 인식 시작, 결과 텍스트는 onText 로 전달(자동 발송 없음).
 * @param {{lang:string, onText:(text:string)=>void}} params
 */
export function useSpeechInput({ lang = 'ko', onText } = {}) {
  const sessionRef = useRef(null);
  const onTextRef = useRef(onText);
  const [listening, setListening] = useState(false);
  const [hintKey, setHintKey] = useState('');
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  useEffect(() => () => {
    try { sessionRef.current?.abort?.(); } catch (e) { /* noop */ }
    sessionRef.current = null;
  }, []);

  const stop = useCallback(() => {
    try { sessionRef.current?.stop?.(); } catch (e) { /* noop */ }
    sessionRef.current = null;
    setListening(false);
  }, []);

  const start = useCallback(() => {
    setHintKey('');
    const session = startSpeechSession({
      lang,
      onText: (text) => {
        setHintKey('');
        if (onTextRef.current) onTextRef.current(text);
      },
      onError: (kind) => {
        if (kind === 'unsupported') setSupported(false);
        setHintKey(micHintKey(kind === 'unsupported' ? 'unsupported' : kind));
      },
      onEnd: () => {
        sessionRef.current = null;
        setListening(false);
      },
    });
    if (!session.supported) {
      setSupported(false);
      setListening(false);
      return;
    }
    sessionRef.current = session;
    setListening(true);
    setHintKey(micHintKey('listening'));
  }, [lang]);

  const toggle = useCallback(() => {
    if (listening) stop();
    else start();
  }, [listening, start, stop]);

  return { listening, supported, hintKey, toggle, stop };
}
