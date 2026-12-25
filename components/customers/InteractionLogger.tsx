import React, { useState, useEffect, useRef } from 'react';
import { Customer, Interaction, InteractionType, NextAction } from '../../types';
import { t, tf, translateInteractionType } from '../../localization';
import { organizeMeetingNotes, OrganizedNotes } from '../../services/geminiService';
import { todayISO, addDays } from '../../lib/dates';
import { isOpen } from '../../lib/insights';
import { aiErrorMessage } from '../Dialogs';
import { CalendarIcon, SparklesIcon, MicrophoneIcon, CheckIcon } from '../icons';

// Minimal typing for the Web Speech API (not in the standard TS DOM lib).
type SpeechRecognitionLike = {
    lang: string; continuous: boolean; interimResults: boolean;
    onresult: ((e: any) => void) | null; onend: (() => void) | null; onerror: (() => void) | null;
    start: () => void; stop: () => void;
};
const getSpeechRecognition = (): (new () => SpeechRecognitionLike) | null =>
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;

export const InteractionLogger: React.FC<{ 
    customer: Customer; 
    onAddInteraction: (customerId: string, interaction: Omit<Interaction, 'id'>) => void;
    onUpdateCustomer: (customerId: string, updatedData: Partial<Omit<Customer, 'id'>>) => void;
    onSetNextAction: (customerId: string, action: NextAction | undefined) => void;
    language: 'en' | 'zh'; 
}> = ({ customer, onAddInteraction, onUpdateCustomer, onSetNextAction, language }) => {
  const [summary, setSummary] = useState('');
  const [type, setType] = useState<InteractionType>(InteractionType.NOTE);
  const [organizing, setOrganizing] = useState(false);
  const [aiResult, setAiResult] = useState<OrganizedNotes | null>(null);
  // After logging, ask for the next step so a follow-up is never forgotten.
  const [askNext, setAskNext] = useState(false);
  const [nextDesc, setNextDesc] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  type QuickLogKey = 'followUp' | 'voicemail' | 'meetingScheduled';

  // Reset the draft when switching customers.
  useEffect(() => {
    setSummary('');
    setType(InteractionType.NOTE);
    setAiResult(null);
    setAiError(null);
    setAskNext(false);
    recognitionRef.current?.stop();
  }, [customer.id]);

  useEffect(() => () => recognitionRef.current?.stop(), []);

  const log = (text: string, interactionType: InteractionType, promptNext = true) => {
    onAddInteraction(customer.id, { type: interactionType, summary: text, date: todayISO() });
    if (promptNext && isOpen(customer)) {
      setNextDesc(customer.nextAction?.description || tf('todayView.defaultAction', language, { name: customer.name }));
      setAskNext(true);
    }
  };

  const setFollowUp = (days: number) => {
    onSetNextAction(customer.id, { description: nextDesc.trim() || tf('todayView.defaultAction', language, { name: customer.name }), dueDate: addDays(todayISO(), days) });
    setAskNext(false);
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!summary.trim()) return;
    log(summary.trim(), type);
    setSummary('');
    setType(InteractionType.NOTE);
    setAiResult(null);
  };

  const handleQuickLog = (templateKey: QuickLogKey, interactionType: InteractionType) => {
      log(t(`quickLog.${templateKey}`, language), interactionType);
  };

  const organize = async () => {
    setOrganizing(true);
    setAiError(null);
    try {
      setAiResult(await organizeMeetingNotes(customer, summary, language));
    } catch (err) {
      setAiError(aiErrorMessage(err, language));
    } finally {
      setOrganizing(false);
    }
  };

  const applyAll = () => {
    if (!aiResult) return;
    log(aiResult.summary, aiResult.type, !aiResult.nextActionDescription);
    if (aiResult.nextActionDescription) {
      onSetNextAction(customer.id, { description: aiResult.nextActionDescription, dueDate: aiResult.nextActionDueDate || addDays(todayISO(), 3) });
    }
    const pains = (aiResult.newPainPoints ?? []).filter(p => !(customer.customerPainPoints ?? []).includes(p));
    const comps = (aiResult.newCompetitors ?? []).filter(c => !(customer.competitors ?? []).includes(c));
    if (pains.length || comps.length) {
      onUpdateCustomer(customer.id, {
        customerPainPoints: [...(customer.customerPainPoints ?? []), ...pains],
        competitors: [...(customer.competitors ?? []), ...comps],
      });
    }
    setSummary('');
    setAiResult(null);
  };

  const toggleDictation = () => {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    const Recognition = getSpeechRecognition();
    if (!Recognition) {
      setAiError(t('logger.dictationUnsupported', language));
      return;
    }
    const rec = new Recognition();
    rec.lang = language === 'zh' ? 'zh-TW' : 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    const base = summary ? `${summary.trimEnd()} ` : '';
    let transcript = '';
    rec.onresult = (e: any) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) transcript += e.results[i][0].transcript;
      }
      setSummary(base + transcript);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  return (
    <form onSubmit={handleSubmit} className="card overflow-hidden focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/15 transition" aria-label={t('logNewInteraction', language)}>
      <textarea
        id="interaction-log-input"
        value={summary}
        onChange={e => setSummary(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSubmit(); }}
        placeholder={`${t('logNewInteraction', language)} — ${t('logInteractionPlaceholder', language)}`}
        aria-label={t('logNewInteraction', language)}
        className="block w-full bg-transparent px-4 pt-3 pb-1 text-sm outline-none focus-visible:outline-none resize-none placeholder:text-text-secondary/70"
        rows={2}
      />
      <div className="flex items-center gap-1.5 px-3 pb-2 flex-wrap">
          <button type="button" onClick={() => handleQuickLog('followUp', InteractionType.EMAIL)} className="btn btn-sm btn-ghost border border-dashed border-border">{t('quickLog.followUp', language)}</button>
          <button type="button" onClick={() => handleQuickLog('voicemail', InteractionType.CALL)} className="btn btn-sm btn-ghost border border-dashed border-border">{t('quickLog.voicemail', language)}</button>
          <button type="button" onClick={() => handleQuickLog('meetingScheduled', InteractionType.MEETING)} className="btn btn-sm btn-ghost border border-dashed border-border">{t('quickLog.meetingScheduled', language)}</button>
      </div>

      {askNext && (
        <div role="group" aria-label={t('followUp.title', language)} className="mx-3 mb-3 p-3 rounded-md border border-primary/30 bg-primary/5 space-y-2 animate-fade-in"
          onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setAskNext(false); } }}>
          <p className="text-sm font-medium flex items-center gap-1.5"><CheckIcon className="w-4 h-4 text-primary" />{t('followUp.title', language)}</p>
          <input value={nextDesc} onChange={e => setNextDesc(e.target.value)} aria-label={t('nextAction', language)} className="input" />
          <div className="flex flex-wrap gap-1.5">
            {([[1, 'followUp.tomorrow'], [3, 'followUp.in3'], [7, 'followUp.nextWeek'], [14, 'followUp.in2w']] as const).map(([days, key]) => (
              <button key={days} type="button" onClick={() => setFollowUp(days)} className="btn btn-sm btn-secondary">{t(key, language)}</button>
            ))}
            <button type="button" onClick={() => setAskNext(false)} className="btn btn-sm btn-ghost ml-auto">{t('followUp.skip', language)}</button>
          </div>
        </div>
      )}

      {aiError && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400 px-4 pb-2">{aiError}</p>}

      {aiResult && (
        <div className="mx-3 mb-3 p-3 rounded-md border border-primary/30 bg-primary/5 space-y-1.5 text-sm">
          <p className="text-xs font-medium flex items-center gap-1 text-primary"><SparklesIcon className="w-3.5 h-3.5" />{t('logger.aiResult', language)}</p>
          <p><span className="chip mr-1.5">{translateInteractionType(aiResult.type, language)}</span>{aiResult.summary}</p>
          {aiResult.nextActionDescription && (
            <p className="flex items-center gap-1.5"><CalendarIcon className="w-4 h-4 text-text-secondary" />{aiResult.nextActionDescription} {aiResult.nextActionDueDate && <span className="text-text-secondary">({aiResult.nextActionDueDate})</span>}</p>
          )}
          {!!aiResult.newPainPoints?.length && <p><span className="text-text-secondary">{t('customerPainPoints', language)}:</span> {aiResult.newPainPoints.join('、')}</p>}
          {!!aiResult.newCompetitors?.length && <p><span className="text-text-secondary">{t('knownCompetitors', language)}:</span> {aiResult.newCompetitors.join('、')}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={applyAll} className="btn btn-sm btn-primary">{t('logger.saveAll', language)}</button>
            <button type="button" onClick={() => { setSummary(aiResult.summary); setType(aiResult.type); setAiResult(null); }} className="btn btn-sm btn-secondary">{t('logger.applySummary', language)}</button>
            <button type="button" onClick={() => setAiResult(null)} className="btn btn-sm btn-ghost">{t('modal.cancel', language)}</button>
          </div>
        </div>
      )}

      <div className="flex justify-between items-center gap-2 flex-wrap px-3 py-2 border-t border-border bg-secondary/40">
        <div className="flex items-center gap-1">
          <select
            value={type}
            onChange={e => setType(e.target.value as InteractionType)}
            aria-label={t('table.type', language)}
            className="btn btn-sm btn-ghost bg-transparent pr-1 cursor-pointer"
          >
            {Object.values(InteractionType).map(it => (
              <option key={it} value={it}>{translateInteractionType(it, language)}</option>
            ))}
          </select>
          <button type="button" onClick={toggleDictation} className={`btn btn-sm ${listening ? 'bg-rose-500 text-white animate-pulse' : 'btn-ghost'}`} title={t('logger.dictate', language)}>
            <MicrophoneIcon className="w-4 h-4" />
            <span className="hidden sm:inline">{t(listening ? 'logger.stopDictate' : 'logger.dictate', language)}</span>
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={organize} disabled={!summary.trim() || organizing} className="btn btn-sm btn-ghost text-primary">
            <SparklesIcon className="w-4 h-4" />
            {t(organizing ? 'logger.organizing' : 'logger.organize', language)}
          </button>
          <button type="submit" className="btn btn-sm btn-primary" disabled={!summary.trim()}>
            {t('logInteraction', language)}
          </button>
        </div>
      </div>
    </form>
  );
};
