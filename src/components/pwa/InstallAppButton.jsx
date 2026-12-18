import React, { useEffect, useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { useI18n } from '@/i18n/I18nContext';

/**
 * 앱 다운로드(PWA 설치) 버튼.
 * 공용 모듈 public/installux.js(window.InstallUX)를 사용해
 * beforeinstallprompt / iOS Safari / 인앱 브라우저 / 이미 설치됨 까지 모두 안내한다.
 *
 * variant:
 *  - "header": 사이트 헤더용 작은 버튼
 *  - "hero": 홈 상단용 큰 버튼
 *  - "inline": 카드/문단 안쪽용
 */
export function useInstallUX() {
  const [standalone, setStandalone] = useState(false);
  useEffect(() => {
    const check = () => {
      // 설치 판정은 공용 모듈(installux.js)과 같은 기준을 쓴다.
      // 브라우저 전체화면(F11)을 '설치됨'으로 오인해 "이미 설치되어 있어요"만 뜨던 문제 방지.
      if (window.InstallUX?.isStandalone) {
        setStandalone(!!window.InstallUX.isStandalone());
        return;
      }
      const mq = window.matchMedia?.('(display-mode: standalone)');
      setStandalone(!!mq?.matches || window.navigator.standalone === true);
    };
    check();
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', check);
    return () => mq?.removeEventListener?.('change', check);
  }, []);
  return { standalone, open: () => window.InstallUX?.start() };
}

export default function InstallAppButton({ variant = 'header', label, className = '' }) {
  const { t } = useI18n();
  const { standalone, open } = useInstallUX();
  const idleLabel = label || t('ui.appInstall.label');
  const runningLabel = t('ui.appInstall.running');
  const ariaLabel = standalone ? runningLabel : (label ? label : t('ui.appInstall.aria'));

  const styles =
    variant === 'hero'
      ? 'inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-[0.99]'
      : variant === 'inline'
        ? 'inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100'
        : 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-700';

  return (
    <button
      type="button"
      onClick={open}
      className={`${styles} ${className}`}
      aria-label={ariaLabel}
      data-testid="install-app-button"
    >
      {standalone ? <Smartphone className="h-4 w-4" /> : <Download className="h-4 w-4" />}
      <span className={variant === 'header' ? 'hidden sm:inline' : ''}>{standalone ? runningLabel : idleLabel}</span>
    </button>
  );
}
