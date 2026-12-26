import React from 'react';
import { t } from '../localization';
import { privacyUrl, type DriveActions } from './DriveAccount';
import { GoogleLogo } from './AuthScreen';

type Language = 'en' | 'zh';

const FEATURES = ['today', 'calendar', 'products', 'ai'] as const;

/** The public page: what Pulse CRM does, where the data goes, and signing in. */
export const HomePage: React.FC<{ actions: DriveActions; language: Language; onToggleLanguage: () => void }> = ({ actions, language, onToggleLanguage }) => {
  const shot = (size: '' | '-phone') => `/home/today${size}-${language}.webp`;
  const privacy = privacyUrl(language);
  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className="app-sidebar">
        <div className="max-w-6xl mx-auto px-5 md:px-8 h-16 flex items-center gap-2.5">
          <img src="/pulse-logo.svg" alt="" className="w-8 h-8" />
          <span className="font-semibold">Pulse CRM</span>
          <a href={privacy} className="btn btn-ghost ml-auto">{t('home.privacy', language)}</a>
          <button onClick={onToggleLanguage} lang={language === 'en' ? 'zh-Hant' : 'en'} className="btn btn-ghost -mr-3.5">{language === 'en' ? '中文' : 'English'}</button>
        </div>
      </header>
      <main>
        <div className="app-sidebar">
          <div className="max-w-6xl mx-auto px-5 md:px-8 pt-10 md:pt-16 pb-40 md:pb-72">
            <h1 className="text-3xl md:text-5xl font-semibold tracking-tight leading-tight md:leading-tight max-w-3xl [text-wrap:balance]">{t('home.title', language)}</h1>
            <p className="mt-5 max-w-xl text-text-secondary leading-relaxed">{t('home.lead', language)}</p>
            <button onClick={actions.connect} disabled={actions.busy} className="btn h-12 px-5 mt-8 bg-white text-[#1f1f1f] hover:bg-white/90"><GoogleLogo />{t('drive.signIn', language)}</button>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-5 md:px-8">
          <picture>
            <source media="(max-width: 767px)" srcSet={shot('-phone')} width={780} height={1400} />
            <img src={shot('')} alt={t('home.shotAlt', language)} width={2560} height={1280} className="-mt-32 md:-mt-60 w-full max-w-[20rem] md:max-w-none mx-auto h-auto rounded-lg border border-border shadow-xl" />
          </picture>

          <section className="mt-16 md:mt-24" aria-labelledby="home-features">
            <h2 id="home-features" className="text-2xl font-semibold tracking-tight">{t('home.featuresTitle', language)}</h2>
            <dl className="mt-8">
              {FEATURES.map(key => (
                <div key={key} className="border-t border-text-primary py-5 grid gap-1.5 md:grid-cols-[16rem_minmax(0,1fr)] md:gap-8">
                  <dt className="font-semibold">{t(`home.features.${key}.title`, language)}</dt>
                  <dd className="text-text-secondary leading-relaxed max-w-2xl">{t(`home.features.${key}.text`, language)}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="mt-12 md:mt-16 rounded-lg bg-secondary p-6 md:p-10 grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)] md:gap-8" aria-labelledby="home-data">
            <h2 id="home-data" className="text-2xl font-semibold tracking-tight">{t('home.dataTitle', language)}</h2>
            <div className="space-y-3 max-w-2xl leading-relaxed">
              <p>{t('home.data.drive', language)}</p>
              <p>{t('home.data.access', language)}</p>
              <p>{t('home.data.ai', language)}</p>
              <p><a href={privacy} className="font-medium underline underline-offset-4">{t('home.readPrivacy', language)}</a></p>
            </div>
          </section>
        </div>
      </main>

      <footer className="max-w-6xl mx-auto px-5 md:px-8 py-10 mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-text-secondary">
        <span>Pulse CRM</span>
        <a href={privacy} className="underline underline-offset-4 hover:text-text-primary">{t('home.privacy', language)}</a>
        <a href="https://github.com/chienchitung/pulse-crm-ai/issues" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-text-primary">{t('home.contact', language)}</a>
      </footer>
    </div>
  );
};
