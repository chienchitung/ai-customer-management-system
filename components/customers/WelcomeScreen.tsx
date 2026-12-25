import React from 'react';
import { t } from '../../localization';
import { LightBulbIcon, PasteIcon } from '../icons';

export const WelcomeScreen: React.FC<{
    onOpenAddCustomerModal: () => void;
    onOpenCapture: () => void;
    onLoadDemo: () => void;
    language: 'en' | 'zh';
}> = ({ onOpenAddCustomerModal, onOpenCapture, onLoadDemo, language }) => (
    <div className="h-full flex flex-col items-center justify-center text-center p-8">
        <div className="p-3 bg-primary/10 rounded-xl mb-5">
            <LightBulbIcon className="w-7 h-7 text-primary" />
        </div>
        <h2 className="text-lg font-semibold text-text-primary">{t('welcome.title', language)}</h2>
        <p className="mt-2 max-w-md text-sm text-text-secondary">{t('welcome.message', language)}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button onClick={onOpenAddCustomerModal} className="btn btn-primary h-9 px-4">
                {t('welcome.cta', language)}
            </button>
            <button onClick={onOpenCapture} className="btn btn-secondary h-9 px-4">
                <PasteIcon className="w-4 h-4" />{t('capture.button', language)}
            </button>
            <button onClick={onLoadDemo} className="btn btn-ghost h-9 px-4">
                {t('emptyCloud.demo', language)}
            </button>
        </div>
    </div>
);
