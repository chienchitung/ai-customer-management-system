import React, { useState } from 'react';
import { CustomerStatus } from '../types';
import { translateStatus } from '../localization';

// Small shared presentational primitives for the redesigned UI.

const STAGE_STEP: Record<CustomerStatus, number> = {
  [CustomerStatus.LEAD]: 1,
  [CustomerStatus.PROSPECT]: 2,
  [CustomerStatus.NEGOTIATION]: 3,
  [CustomerStatus.CLOSED_WON]: 4,
  [CustomerStatus.CLOSED_LOST]: 0,
};

/** How far a deal has come, as four steps. Lost deals show none. Always shown next to the stage's name. */
export const StageMeter: React.FC<{ status: CustomerStatus }> = ({ status }) => (
  <span className="inline-flex gap-[2px] flex-shrink-0" aria-hidden="true">
    {[1, 2, 3, 4].map(n => (
      <span key={n} className={`w-[5px] h-2.5 rounded-[1px] ${n > STAGE_STEP[status] ? 'bg-border' : status === CustomerStatus.CLOSED_WON ? 'bg-won' : 'bg-text-primary'}`} />
    ))}
  </span>
);

export const StatusBadge: React.FC<{ status: CustomerStatus; language: 'en' | 'zh'; className?: string }> = ({ status, language, className = '' }) => (
  <span className={`chip ${status === CustomerStatus.CLOSED_LOST ? 'text-text-secondary' : ''} ${className}`}>
    <StageMeter status={status} />
    {translateStatus(status, language)}
  </span>
);

const initials = (name: string) => {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  // CJK names: use the first character; Latin names: first letters of first two words.
  if (/[㐀-鿿]/.test(trimmed[0])) return trimmed[0];
  return trimmed.split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('');
};

/** The signed-in user, with the picture Google shows for the account. Falls back to an initial. */
export const AccountPhoto: React.FC<{ name: string; photo?: string; size?: 'md' | 'lg' }> = ({ name, photo, size = 'md' }) => {
  const [failed, setFailed] = useState('');
  const box = `${size === 'lg' ? 'w-14 h-14 text-xl' : 'w-8 h-8 text-sm'} rounded-full flex-shrink-0`;
  return photo && failed !== photo
    ? <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setFailed(photo)} className={`${box} object-cover bg-secondary`} />
    : <span aria-hidden="true" className={`${box} bg-secondary text-text-primary border border-border flex items-center justify-center font-semibold`}>{initials(name)[0]}</span>;
};

export const Avatar: React.FC<{ name: string; size?: 'sm' | 'md' | 'lg' }> = ({ name, size = 'md' }) => {
  const sizes = { sm: 'w-6 h-6 text-[10px]', md: 'w-8 h-8 text-xs', lg: 'w-11 h-11 text-sm' };
  return (
    <span aria-hidden="true" className={`${sizes[size]} bg-secondary text-text-primary rounded-md flex items-center justify-center font-semibold flex-shrink-0`}>
      {initials(name)}
    </span>
  );
};

export interface TabItem<K extends string> {
  key: K;
  label: string;
  count?: number;
}

export function Tabs<K extends string>({ tabs, active, onChange, label }: { tabs: TabItem<K>[]; active: K; onChange: (k: K) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-5 border-b border-border overflow-x-auto">
      {tabs.map(tab => (
        <button
          key={tab.key}
          role="tab"
          aria-selected={active === tab.key}
          onClick={() => onChange(tab.key)}
          className={`relative py-2.5 text-sm whitespace-nowrap font-medium transition-colors -mb-px border-b-[3px] ${
            active === tab.key ? 'border-marker text-text-primary font-semibold' : 'border-transparent text-text-secondary hover:text-text-primary'
          }`}
        >
          {tab.label}
          {tab.count !== undefined && tab.count > 0 && <span className="ml-1.5 text-xs text-text-secondary">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export const Wordmark: React.FC = () => <span className="whitespace-nowrap">PulseCRM <span className="font-normal text-text-secondary">AI</span></span>;
