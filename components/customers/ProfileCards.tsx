import React from 'react';
import { Customer, KeyContact } from '../../types';
import { t } from '../../localization';
import { DealAmount } from '../Currency';
import { Avatar } from '../ui';
import { IdentificationIcon } from '../icons';

export const KeyContactsCard: React.FC<{ contacts?: KeyContact[], language: 'en' | 'zh' }> = ({ contacts, language }) => (
    <div className="card p-4">
        <div className="flex items-center gap-2 mb-2">
             <IdentificationIcon className="w-4 h-4 text-text-secondary" />
             <h3 className="card-title">{t('keyContacts', language)}</h3>
        </div>
        {contacts && contacts.length > 0 ? (
            <ul className="space-y-2">
                {contacts.map(contact => (
                    <li key={contact.id} className="text-sm flex items-center gap-2">
                        <Avatar name={contact.name} size="sm" />
                        <span className="font-medium text-text-primary">{contact.name}</span>
                        <span className="text-text-secondary text-xs">{contact.title}</span>
                    </li>
                ))}
            </ul>
        ) : (
            <p className="text-text-secondary text-sm">{t('noContacts', language)}</p>
        )}
    </div>
);

export const CustomerProfileCard: React.FC<{customer: Customer, language: 'en' | 'zh'}> = ({ customer, language }) => (
    <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
            <div>
                <h4 className="text-xs font-medium text-text-secondary mb-1">{t('dealValue', language)}</h4>
                <p className="text-base font-semibold tabular-nums"><DealAmount customer={customer} equivalent /></p>
            </div>
             <div>
                <h4 className="text-xs font-medium text-text-secondary mb-1">{t('knownCompetitors', language)}</h4>
                <p className="text-sm text-text-primary">{customer.competitors?.join(', ') || t('notAvailable', language)}</p>
            </div>
            <div className="md:col-span-2">
                <h4 className="text-xs font-medium text-text-secondary mb-1">{t('customerPainPoints', language)}</h4>
                {customer.customerPainPoints && customer.customerPainPoints.length > 0 ? (
                    <ul className="list-disc list-inside space-y-1">
                       {customer.customerPainPoints.map((point, index) => (
                           <li key={index} className="text-sm text-text-primary">{point}</li>
                       ))}
                    </ul>
                ) : (
                    <p className="text-sm text-text-primary">{t('notAvailable', language)}</p>
                )}
            </div>
        </div>
    </div>
);
