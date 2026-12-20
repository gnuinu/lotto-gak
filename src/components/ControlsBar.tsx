import { LOCALES, LOCALE_LABELS, useI18n } from '../i18n/index.ts';
import { useMotion } from '../store/useMotion.ts';
import { useSound } from '../store/useSound.ts';
import { useTheme } from '../store/useTheme.ts';
import {
  MoonIcon,
  PauseIcon,
  PlayIcon,
  SunIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from './Icons.tsx';

interface Props {
  compact?: boolean;
}

/**
 * 언어 전환(KO/EN/JA/ZH), 효과음/진동, 애니메이션 켜기/끄기, 다크/라이트 테마 토글 모음.
 * 표지 화면과 메인 앱 헤더에서 공통으로 사용한다.
 */
export function ControlsBar({ compact = false }: Props) {
  const locale = useI18n((s) => s.locale);
  const setLocale = useI18n((s) => s.setLocale);
  const t = useI18n((s) => s.t);
  const resolvedTheme = useTheme((s) => s.resolved);
  const toggleTheme = useTheme((s) => s.toggle);
  const motionEnabled = useMotion((s) => s.enabled);
  const toggleMotion = useMotion((s) => s.toggle);
  const soundEnabled = useSound((s) => s.enabled);
  const toggleSound = useSound((s) => s.toggle);

  return (
    <div className={`controls-bar${compact ? ' controls-bar--compact' : ''}`}>
      <div className="lang-switch" role="group" aria-label={t('controls.languageLabel')}>
        {LOCALES.map((code) => (
          <button
            key={code}
            type="button"
            className="lang-switch__btn"
            aria-pressed={locale === code}
            onClick={() => setLocale(code)}
          >
            {LOCALE_LABELS[code]}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="icon-toggle"
        onClick={toggleSound}
        aria-pressed={soundEnabled}
        aria-label={soundEnabled ? t('controls.soundOn') : t('controls.soundOff')}
        title={soundEnabled ? t('controls.soundOn') : t('controls.soundOff')}
      >
        {soundEnabled ? <VolumeOnIcon size={15} /> : <VolumeOffIcon size={15} />}
      </button>

      <button
        type="button"
        className="icon-toggle"
        onClick={toggleMotion}
        aria-pressed={motionEnabled}
        aria-label={motionEnabled ? t('controls.motionOn') : t('controls.motionOff')}
        title={motionEnabled ? t('controls.motionOn') : t('controls.motionOff')}
      >
        {motionEnabled ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
      </button>

      <button
        type="button"
        className="icon-toggle"
        onClick={toggleTheme}
        aria-label={resolvedTheme === 'dark' ? t('controls.themeToLight') : t('controls.themeToDark')}
        title={resolvedTheme === 'dark' ? t('controls.themeToLight') : t('controls.themeToDark')}
      >
        {resolvedTheme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
      </button>
    </div>
  );
}
