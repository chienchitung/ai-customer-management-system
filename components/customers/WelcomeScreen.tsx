import React from 'react';
import { t } from '../../localization';
import { PasteIcon } from '../icons';

export const WelcomeScreen: React.FC<{
    onOpenAddCustomerModal: () => void;
    onOpenCapture: () => void;
    onLoadDemo: () => void;
    language: 'en' | 'zh';
}> = ({ onOpenAddCustomerModal, onOpenCapture, onLoadDemo, language }) => (
    <div className="h-full max-w-lg mx-auto flex flex-col justify-center py-8">
        <h2 className="text-[28px] leading-9 font-semibold text-text-primary">{t('welcome.title', language)}</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-text-secondary">{t('welcome.message', language)}</p>
        <div className="mt-6 flex flex-wrap gap-2">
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
