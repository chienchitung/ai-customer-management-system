import React from 'react';
import { Customer, KeyContact } from '../../types';
import { t } from '../../localization';

export const KeyContactsCard: React.FC<{ contacts?: KeyContact[], language: 'en' | 'zh' }> = ({ contacts, language }) => (
    <section className="part">
        <h3 className="card-title mb-2">{t('keyContacts', language)}</h3>
        {contacts && contacts.length > 0 ? (
            <ul className="space-y-2">
                {contacts.map(contact => (
                    <li key={contact.id} className="text-sm flex items-baseline gap-2">
                        <span className="font-medium text-text-primary">{contact.name}</span>
                        <span className="text-text-secondary text-xs">{contact.title}</span>
                    </li>
                ))}
            </ul>
        ) : (
            <p className="text-text-secondary text-sm">{t('noContacts', language)}</p>
        )}
    </section>
);

export const CustomerProfileCard: React.FC<{customer: Customer, language: 'en' | 'zh'}> = ({ customer, language }) => (
    <section className="part">
        <h3 className="card-title mb-3">{t('detail.background', language)}</h3>
        <div className="space-y-4">
             <div>
                <h4 className="text-xs font-medium text-text-secondary mb-1">{t('knownCompetitors', language)}</h4>
                <p className="text-sm text-text-primary">{customer.competitors?.join(', ') || t('notAvailable', language)}</p>
            </div>
            <div>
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
    </section>
);
