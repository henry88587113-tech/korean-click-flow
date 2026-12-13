/**
 * useFranchiseData.js — 가맹점 화면용 데이터 로더 훅
 *
 * · 필요한 컬렉션을 한 번에 읽고, 변경 이벤트·다른 탭 저장·30초 주기(탭이 보일 때만)로 새로 읽는다.
 * · 첫 진입 시 샘플 데이터를 이 브라우저에만 넣어 화면이 비어 보이지 않게 한다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadCollections, onFranchiseChange } from './store';
import { ensureSeedOnce } from './ensureSeed';

const DEFAULT_KEYS = ['applications', 'academies', 'students', 'attendance', 'homework', 'homeworkResults', 'learning', 'invoices', 'notices', 'aiMissions'];

export function useFranchiseData(keys = DEFAULT_KEYS, { pollMs = 60000 } = {}) {
  const keyString = keys.join(',');
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [cloudOk, setCloudOk] = useState(true);
  const [localCount, setLocalCount] = useState(0);
  const [updatedAt, setUpdatedAt] = useState(0);
  const alive = useRef(true);

  const reload = useCallback(
    async ({ quiet = false } = {}) => {
      if (!quiet) setLoading(true);
      ensureSeedOnce();
      try {
        const res = await loadCollections(keyString.split(','));
        if (!alive.current) return;
        const next = {};
        let allCloud = true;
        let locals = 0;
        for (const [k, v] of Object.entries(res)) {
          next[k] = v.rows;
          if (!v.cloudOk) allCloud = false;
          locals += v.localCount;
        }
        setData(next);
        setCloudOk(allCloud);
        setLocalCount(locals);
        setUpdatedAt(Date.now());
      } finally {
        if (alive.current) setLoading(false);
      }
    },
    [keyString]
  );

  useEffect(() => {
    alive.current = true;
    reload();
    const off = onFranchiseChange(() => reload({ quiet: true }));
    let timer = null;
    if (pollMs > 0) {
      timer = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        reload({ quiet: true });
      }, pollMs);
    }
    const onFocus = () => reload({ quiet: true });
    window.addEventListener('focus', onFocus);
    return () => {
      alive.current = false;
      off();
      if (timer) clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
    // reload/keyString이 바뀔 때만 다시 연결한다.
  }, [reload, pollMs]);

  return { data, loading, cloudOk, localCount, updatedAt, reload };
}
