import React, { useEffect } from 'react';
import { Wordmark } from './ui';
import { t } from '../localization';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { privacyUrl, type DriveActions } from './DriveAccount';
import { DeskScene } from './home/DeskScene';
import { Heartbeat } from './home/Heartbeat';

type Language = 'en' | 'zh';

// Wide screens and narrow panels alternate, so each picture shows its feature at a readable size.
const FEATURES = [['today', true], ['document', false], ['ai', false], ['calendar', true]] as const;
const DATA = ['where', 'who', 'ai'] as const;
const WRAP = 'max-w-[76rem] mx-auto px-5 md:px-8';
const H2 = 'text-2xl md:text-[2.5rem] font-semibold tracking-tight leading-snug md:leading-tight [text-wrap:balance] [word-break:keep-all] [overflow-wrap:anywhere]';

/** The public page: what PulseCRM AI does, where the data goes, and signing in. */
export const HomePage: React.FC<{ actions: DriveActions; language: Language; onToggleLanguage: () => void }> = ({ actions, language, onToggleLanguage }) => {
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const privacy = privacyUrl(language);
  // Links from the privacy page point at sections that did not exist yet when the page loaded.
  useEffect(() => { if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, []);
  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className="app-sidebar sticky top-0 z-30 bg-background">
        <div className={`${WRAP} h-16 flex items-center gap-1`}>
          <a href="/" className="flex items-center gap-2.5 font-semibold mr-auto whitespace-nowrap"><img src="/pulse-logo.svg" alt="" className="w-8 h-8" /><Wordmark /></a>
          <a href="#home-features" className="btn btn-ghost hidden md:inline-flex">{t('home.nav.product', language)}</a>
          <a href="#home-data" className="btn btn-ghost hidden md:inline-flex">{t('home.nav.data', language)}</a>
          <button onClick={onToggleLanguage} lang={language === 'en' ? 'zh-Hant' : 'en'} className="btn btn-ghost sm:mr-2">{language === 'en' ? '中文' : 'English'}</button>
          <button onClick={actions.connect} disabled={actions.busy} title={t('drive.signIn', language)} className="btn btn-primary">{t('home.signIn', language)}</button>
        </div>
      </header>

      <main>
        <div className="app-sidebar bg-background overflow-hidden">
          <div className={`${WRAP} pt-10 md:pt-14 pb-10 md:pb-14`}>
            <h1 className="text-[2.5rem] sm:text-6xl xl:text-7xl font-semibold tracking-tight leading-[1.2]">
              <span className="block [text-wrap:balance]">{t('home.title1', language)}</span>
              <span className="block [text-wrap:balance]">{t('home.title2', language)}<mark className="home-stroke">{t('home.title3', language)}</mark></span>
            </h1>
            <p className="mt-5 md:mt-6 max-w-2xl text-base md:text-lg text-text-secondary leading-relaxed">{t('home.lead', language)}</p>
            <div className="mt-10 md:mt-12"><DeskScene language={language} still={still} /></div>
            <p className="mt-6 pr-12 text-sm text-text-secondary">{t('home.scene.note', language)}</p>
          </div>
        </div>

        <section className={`${WRAP} pt-16 md:pt-28`} aria-labelledby="home-features">
          <h2 id="home-features" className={`scroll-mt-24 ${H2}`}>{t('home.featuresTitle', language)}</h2>
          <div className="mt-8 md:mt-12 grid gap-4 md:gap-6 lg:grid-cols-5">
            {FEATURES.map(([key, wide]) => (
              <article key={key} className={`home-feature ${wide ? 'is-wide lg:col-span-3' : 'lg:col-span-2'}`} aria-labelledby={`home-${key}`}>
                <h3 id={`home-${key}`} className="scroll-mt-24 text-xl md:text-2xl font-semibold">{t(`home.features.${key}.title`, language)}</h3>
                <p className="mt-2 max-w-md text-text-secondary leading-relaxed">{t(`home.features.${key}.text`, language)}</p>
                <div className="home-feature-screen">
                  <img src={`/home/${key}-${language}.webp`} alt={t(`home.features.${key}.alt`, language)} width={wide ? 1640 : 816} height={wide ? 1120 : 1000} loading="lazy" />
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className={`${WRAP} py-16 md:py-28`} aria-labelledby="home-data">
          <h2 id="home-data" className={`scroll-mt-24 ${H2}`}>{t('home.dataTitle', language)}</h2>
          <dl className="mt-8 md:mt-12 grid gap-8 md:grid-cols-3 md:gap-10">
            {DATA.map(key => (
              <div key={key} className="border-t border-text-primary pt-4">
                <dt className="font-semibold md:text-lg">{t(`home.data.${key}.q`, language)}</dt>
                <dd className="mt-2 text-text-secondary leading-relaxed">{t(`home.data.${key}.a`, language)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-10"><a href={privacy} className="font-medium underline underline-offset-4">{t('home.readPrivacy', language)}</a></p>
        </section>
      </main>

      <footer className="app-sidebar bg-background">
        <div className="overflow-hidden flex justify-end pt-10 md:pt-14"><Heartbeat still={still} /></div>
        <div className={`${WRAP} pt-10 md:pt-12 pb-10 md:pb-12 flex flex-col lg:flex-row lg:items-start justify-between gap-8`}>
          <div>
            <p className="flex items-center gap-2.5 font-semibold"><img src="/pulse-logo.svg" alt="" className="w-8 h-8" /><Wordmark /></p>
            <p className="mt-3 text-sm text-text-secondary leading-relaxed max-w-xs">{t('home.footerAbout', language)}</p>
          </div>
          <nav aria-label={t('home.nav.product', language)}>
            <ul className="footer-links">
              {FEATURES.map(([key]) => <li key={key}><a href={`#home-${key}`}>{t(`home.features.${key}.title`, language)}</a></li>)}
              <li><a href="#home-data">{t('home.nav.data', language)}</a></li>
              <li><button type="button" onClick={actions.connect} disabled={actions.busy}>{t('home.signIn', language)}</button></li>
            </ul>
          </nav>
        </div>
        <div className={WRAP}>
          <div className="footer-legal"><p>{t('home.rights', language)}</p><a href={privacy}>{t('home.privacy', language)}</a></div>
        </div>
      </footer>
    </div>
  );
};
