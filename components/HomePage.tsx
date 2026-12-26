import React from 'react';
import { t } from '../localization';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { privacyUrl, type DriveActions } from './DriveAccount';
import { GoogleLogo } from './AuthScreen';
import { DeskScene } from './home/DeskScene';

type Language = 'en' | 'zh';

const SCREENS = ['today', 'calendar'] as const;
const DATA = ['where', 'who', 'ai'] as const;
const WRAP = 'max-w-[76rem] mx-auto px-5 md:px-8';
const H2 = 'text-2xl md:text-[2.5rem] font-semibold tracking-tight leading-snug md:leading-tight [text-wrap:balance] [word-break:keep-all] [overflow-wrap:anywhere]';

/** The public page: what Pulse CRM does, where the data goes, and signing in. */
export const HomePage: React.FC<{ actions: DriveActions; language: Language; onToggleLanguage: () => void }> = ({ actions, language, onToggleLanguage }) => {
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const privacy = privacyUrl(language);
  const signIn = <button onClick={actions.connect} disabled={actions.busy} className="btn h-12 px-5 text-base bg-white text-[#1f1f1f] border border-[#747775] hover:bg-[#f1f4f3]"><GoogleLogo />{t('drive.signIn', language)}</button>;
  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className={`${WRAP} h-16 md:h-20 flex items-center gap-1 sm:gap-2`}>
        <img src="/pulse-logo.svg" alt="" className="w-8 h-8 mr-1" />
        <span className="font-semibold mr-auto whitespace-nowrap">Pulse CRM</span>
        <a href={privacy} className="btn btn-ghost hidden sm:inline-flex">{t('home.privacy', language)}</a>
        <button onClick={onToggleLanguage} lang={language === 'en' ? 'zh-Hant' : 'en'} className="btn btn-ghost">{language === 'en' ? '中文' : 'English'}</button>
        <button onClick={actions.connect} disabled={actions.busy} className="btn btn-primary">{t('home.signIn', language)}</button>
      </header>

      <main>
        <div className={`${WRAP} pt-8 md:pt-12 pb-10 md:pb-14 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16 lg:items-end`}>
          <h1 className="text-[2.5rem] sm:text-6xl xl:text-7xl font-semibold tracking-tight leading-[1.15]">
            <span className="block [text-wrap:balance]">{t('home.title1', language)}</span><span className="block [text-wrap:balance]">{t('home.title2', language)}</span>
          </h1>
          <div>
            <p className="text-base md:text-lg text-text-secondary leading-relaxed">{t('home.lead', language)}</p>
            <div className="mt-5">{signIn}</div>
          </div>
        </div>

        <div className="app-sidebar overflow-hidden">
          <div className={`${WRAP} py-8 md:py-14`}>
            <DeskScene language={language} still={still} />
            <p className="mt-6 pr-12 text-sm text-text-secondary">{t('home.scene.note', language)}</p>
          </div>
        </div>

        {SCREENS.map(key => (
          <section key={key} className={`${WRAP} pt-16 md:pt-28`} aria-labelledby={`home-${key}`}>
            <div className="grid gap-3 md:grid-cols-2 md:gap-16">
              <h2 id={`home-${key}`} className={H2}>{t(`home.screens.${key}.title`, language)}</h2>
              <p className="text-text-secondary leading-relaxed md:text-lg md:leading-relaxed md:pt-1.5">{t(`home.screens.${key}.text`, language)}</p>
            </div>
            <picture>
              <source media="(max-width: 767px)" srcSet={`/home/${key}-phone-${language}.webp`} width={780} height={1400} />
              <img src={`/home/${key}-${language}.webp`} alt={t(`home.screens.${key}.alt`, language)} width={2560} height={1280} loading="lazy" className="mt-8 md:mt-12 w-full max-w-[20rem] md:max-w-none h-auto rounded-md border border-border" />
            </picture>
          </section>
        ))}

        <section className={`${WRAP} py-16 md:py-28`} aria-labelledby="home-data">
          <h2 id="home-data" className={H2}>{t('home.dataTitle', language)}</h2>
          <dl className="mt-8 md:mt-12 border-b border-border">
            {DATA.map(key => (
              <div key={key} className="border-t border-border py-6 grid gap-2 md:grid-cols-2 md:gap-16">
                <dt className="font-semibold md:text-lg">{t(`home.data.${key}.q`, language)}</dt>
                <dd className="text-text-secondary leading-relaxed">{t(`home.data.${key}.a`, language)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6"><a href={privacy} className="font-medium underline underline-offset-4">{t('home.readPrivacy', language)}</a></p>
        </section>
      </main>

      <div className="app-sidebar relative overflow-hidden">
        <svg viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden="true" className="home-pulse absolute inset-x-0 bottom-20 w-full h-40 md:h-56">
          <path pathLength={1} d="M0 130H610l22-22 22 22h34l16 22 30-138 34 172 22-56h40l26-26 26 26H1200" fill="none" stroke="rgb(var(--color-marker))" strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <section className={`${WRAP} relative pt-16 md:pt-24 pb-56 md:pb-72`} aria-labelledby="home-start">
          <h2 id="home-start" className="text-4xl md:text-6xl font-semibold tracking-tight leading-tight md:leading-tight">{t('home.startTitle', language)}</h2>
          <p className="mt-4 mb-7 text-text-secondary md:text-lg">{t('home.startText', language)}</p>
          {signIn}
        </section>
        <footer className={`${WRAP} relative py-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-text-secondary`}>
          <span>Pulse CRM</span>
          <a href={privacy} className="underline underline-offset-4 hover:text-text-primary">{t('home.privacy', language)}</a>
          <a href="https://github.com/chienchitung/pulse-crm-ai/issues" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-text-primary">{t('home.contact', language)}</a>
        </footer>
      </div>
    </div>
  );
};
