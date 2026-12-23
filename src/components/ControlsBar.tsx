import { useEffect, useRef, useState } from 'react';

import { LOCALES, LOCALE_LABELS, useI18n, type Locale } from '../i18n/index.ts';
import { useMotion } from '../store/useMotion.ts';
import { useSound } from '../store/useSound.ts';
import { useTheme } from '../store/useTheme.ts';
import { SettingsIcon } from './Icons.tsx';

/**
 * 설정 버튼 하나. 누르면 언어, 효과음, 애니메이션, 화면 밝기가 이름과 함께 펼쳐진다.
 * 표지 화면과 메인 앱 헤더에서 공통으로 사용한다.
 */
export function ControlsBar() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const locale = useI18n((s) => s.locale);
  const setLocale = useI18n((s) => s.setLocale);
  const t = useI18n((s) => s.t);
  const dark = useTheme((s) => s.resolved) === 'dark';
  const toggleTheme = useTheme((s) => s.toggle);
  const motionEnabled = useMotion((s) => s.enabled);
  const toggleMotion = useMotion((s) => s.toggle);
  const soundEnabled = useSound((s) => s.enabled);
  const toggleSound = useSound((s) => s.toggle);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const switches = [
    { label: t('controls.sound'), on: soundEnabled, toggle: toggleSound },
    { label: t('controls.motion'), on: motionEnabled, toggle: toggleMotion },
    { label: t('controls.dark'), on: dark, toggle: toggleTheme },
  ];

  return (
    <div className="settings" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="settings__button"
        aria-label={t('controls.open')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SettingsIcon size={22} />
      </button>
      {open && (
        <div className="settings__panel" role="group" aria-label={t('controls.open')}>
          {switches.map(({ label, on, toggle }) => (
            <button key={label} type="button" role="switch" aria-checked={on} className="settings__row" onClick={toggle}>
              {label}
              <i className="settings__switch" aria-hidden="true" />
            </button>
          ))}
          <label className="settings__row">
            {t('controls.languageLabel')}
            <select className="settings__select" value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
              {LOCALES.map((code) => (
                <option key={code} value={code}>
                  {LOCALE_LABELS[code]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}
