import React from 'react';
import { useTranslation } from '../i18n';

interface LanguageToggleProps {
  variant?: 'navbar' | 'hero' | 'compact';
}

export const LanguageToggle: React.FC<LanguageToggleProps> = ({ variant = 'navbar' }) => {
  const { lang, setLang, t } = useTranslation();

  const isHero = variant === 'hero';
  const isCompact = variant === 'compact';

  return (
    <div
      role="group"
      aria-label={t('common.switchLanguageAria')}
      className={`lang-toggle lang-toggle-${variant}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        background: isHero ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.08)',
        border: isHero ? '1px solid rgba(255, 255, 255, 0.28)' : '1px solid rgba(255, 255, 255, 0.2)',
        borderRadius: '9999px',
        padding: isCompact ? '2px' : '3px',
        gap: '2px',
        backdropFilter: 'blur(8px)',
        flexShrink: 0,
      }}
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        style={{
          border: 'none',
          borderRadius: '9999px',
          padding: isHero ? '6px 14px' : isCompact ? '4px 9px' : '5px 11px',
          fontSize: isHero ? '0.85rem' : isCompact ? '0.72rem' : '0.78rem',
          fontWeight: 700,
          cursor: 'pointer',
          transition: 'all 150ms ease',
          background: lang === 'en' ? '#ffffff' : 'transparent',
          color: lang === 'en' ? '#0f172a' : '#e2e8f0',
          whiteSpace: 'nowrap',
        }}
      >
        English
      </button>
      <span style={{ color: 'rgba(255,255,255,0.35)', fontSize: '0.75rem', userSelect: 'none' }}>|</span>
      <button
        type="button"
        onClick={() => setLang('ta')}
        aria-pressed={lang === 'ta'}
        style={{
          border: 'none',
          borderRadius: '9999px',
          padding: isHero ? '6px 14px' : isCompact ? '4px 9px' : '5px 11px',
          fontSize: isHero ? '0.85rem' : isCompact ? '0.72rem' : '0.78rem',
          fontWeight: 700,
          cursor: 'pointer',
          transition: 'all 150ms ease',
          background: lang === 'ta' ? '#ffffff' : 'transparent',
          color: lang === 'ta' ? '#0f172a' : '#e2e8f0',
          whiteSpace: 'nowrap',
        }}
      >
        தமிழ்
      </button>
    </div>
  );
};

export default LanguageToggle;
