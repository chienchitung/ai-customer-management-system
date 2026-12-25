import React from 'react';
import { CustomerStatus } from '../../types';
import { t, tf, translateStatus } from '../../localization';

export const BulkBar: React.FC<{
    count: number;
    language: 'en' | 'zh';
    onSelectAll: () => void;
    onClear: () => void;
    onStatus: (status: CustomerStatus) => void;
    onFollowUp: () => void;
    onDelete: () => void;
}> = ({ count, language, onSelectAll, onClear, onStatus, onFollowUp, onDelete }) => (
    <div className="px-3 py-2 border-b border-border bg-primary/5 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-semibold text-primary">{tf('bulk.selected', language, { n: count })}</span>
        <select
            value=""
            onChange={e => { if (e.target.value) onStatus(e.target.value as CustomerStatus); }}
            className="btn btn-sm btn-secondary cursor-pointer"
            aria-label={t('bulk.setStatus', language)}
        >
            <option value="">{t('bulk.setStatus', language)}</option>
            {Object.values(CustomerStatus).map(s => <option key={s} value={s}>{translateStatus(s, language)}</option>)}
        </select>
        <button onClick={onFollowUp} className="btn btn-sm btn-secondary">{t('bulk.followUp', language)}</button>
        <button onClick={onSelectAll} className="btn btn-sm btn-ghost">{t('bulk.selectAll', language)}</button>
        <button onClick={onClear} className="btn btn-sm btn-ghost">{t('bulk.clear', language)}</button>
        <button onClick={onDelete} className="btn btn-sm btn-ghost text-rose-600 dark:text-rose-400 ml-auto">{t('bulk.delete', language)}</button>
    </div>
);
