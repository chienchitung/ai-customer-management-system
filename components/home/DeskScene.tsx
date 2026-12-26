import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { t } from '../../localization';

type Language = 'en' | 'zh';
/** `text` has one [[part]] the highlighter picks out. `row` is where that part ends up in the list. */
interface Slip { kind: string; head?: string; sub?: string; text: string; row: number; task: string; who: string; due: string; tone?: 'today' }

const SLIPS: Record<Language, Slip[]> = {
  zh: [
    { kind: '通話筆記', text: '雅婷想先買 20 個帳號，預算抓 18 萬，還要跟主管討論。[[下週三前寄報價單]]，順便附導入時程。', row: 2, task: '寄報價單', who: '林雅婷，日晴設計', due: '週三' },
    { kind: '郵件', head: 'Re: 試用問題', sub: '周柏宇', text: '試用起來很順，但主管擔心搬資料會停機。[[今天下午能和工程師談談嗎？]]', row: 0, task: '約工程師開會', who: '周柏宇，向陽電子', due: '今天', tone: 'today' },
    { kind: '合約', head: '第七條　合約期間', text: '本合約自簽署日起生效，[[至 1 月 15 日止]]，期滿前雙方得另議續約。', row: 3, task: '談車隊系統續約', who: '遠山物流', due: '1/15 到期' },
    { kind: '名片', head: '陳思妤', sub: '採購經理，禾木家居', text: '展場聊過，對年約有興趣，[[明天打給她]]', row: 1, task: '打電話', who: '陳思妤，禾木家居', due: '明天' },
  ],
  en: [
    { kind: 'Call notes', text: 'Maya wants 20 seats to start, budget around $6k, has to check with her manager. [[Send the quote by Wednesday]] and add the rollout plan.', row: 2, task: 'Send the quote', who: 'Maya Lin, Brightday Design', due: 'Wed' },
    { kind: 'Email', head: 'Re: Trial question', sub: 'Peter Chow', text: 'The trial has gone well, but my manager worries about downtime. [[Can we talk to an engineer this afternoon?]]', row: 0, task: 'Set up a call with an engineer', who: 'Peter Chow, Sunside', due: 'Today', tone: 'today' },
    { kind: 'Contract', head: '7. Term', text: 'This agreement takes effect on signing and [[ends on January 15]], before which the parties may agree on a renewal.', row: 3, task: 'Discuss the fleet system renewal', who: 'Farhill Logistics', due: 'Ends 1/15' },
    { kind: 'Business card', head: 'Sue Chen', sub: 'Purchasing, Hemu Home', text: 'Met at the fair, interested in a yearly plan, [[call her tomorrow]]', row: 1, task: 'Call', who: 'Sue Chen, Hemu Home', due: 'Tomorrow' },
  ],
};

const READ_MS = 1500;
const FILE_MS = 1100;
const HOLD_MS = 5000;
/** Two steps for each slip: read it, then file what was found. */
const LAST = 8;
/** A monitor line with one heartbeat for each slip, in the half of its stretch where the slip is read. */
const HEARTBEATS = 'M0 50' + [0, 1, 2, 3].map(i => `H${i * 300 + 40}l9-9 9 9h12l7 9 14-54 15 66 9-21h14l9-10 9 10`).join('') + 'H1200';

/** Slips from a messy desk are read one by one, and what needs doing moves into one list. */
export const DeskScene: React.FC<{ language: Language; still: boolean }> = ({ language, still }) => {
  const slips = SLIPS[language];
  const [playing, setPlaying] = useState(true);
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const flyer = useRef<HTMLSpanElement>(null);
  const at = still ? LAST : step;
  const reading = at % 2 ? (at - 1) / 2 : -1;
  const running = playing && visible && !still;

  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.2 });
    if (stage.current) seen.observe(stage.current);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setStep(s => (s < LAST ? s + 1 : 0)), step === LAST ? HOLD_MS : step === 0 ? 1900 : step % 2 ? READ_MS : FILE_MS);
    return () => clearTimeout(timer);
  }, [running, step]);

  // The highlighted words travel from the slip to their line in the list.
  useLayoutEffect(() => {
    if (still || step === 0 || step % 2) return;
    const slip = step / 2 - 1;
    const from = stage.current?.querySelector(`[data-slip="${slip}"] mark`)?.getClientRects()[0];
    const to = stage.current?.querySelector(`[data-row="${slips[slip].row}"]`)?.getBoundingClientRect();
    const base = stage.current?.getBoundingClientRect();
    if (!flyer.current?.animate || !from || !to || !base) return;
    const x = [from.left - base.left, to.left - base.left], y = [from.top - base.top, to.top - base.top];
    const flight = flyer.current.animate([
      { transform: `translate(${x[0]}px, ${y[0]}px)`, width: `${from.width}px`, height: `${from.height}px`, opacity: 1 },
      { transform: `translate(${(x[0] + x[1]) / 2}px, ${Math.min(y[0], y[1]) - 30}px) rotate(-3deg)`, width: `${from.width * 0.8}px`, height: `${from.height}px`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x[1]}px, ${y[1]}px)`, width: `${to.width}px`, height: `${to.height}px`, opacity: 1, offset: 0.85 },
      { transform: `translate(${x[1]}px, ${y[1]}px)`, width: `${to.width}px`, height: `${to.height}px`, opacity: 0 },
    ], { duration: 900, easing: 'cubic-bezier(.5, 0, .2, 1)' });
    return () => flight.cancel();
  }, [step, still, slips]);

  const rows = slips.map((slip, i) => ({ ...slip, filed: at >= i * 2 + 2 })).sort((a, b) => a.row - b.row);
  const label = t(playing ? 'home.scene.pause' : 'home.scene.play', language);
  return (
    <div ref={stage} role="group" aria-label={t('home.scene.label', language)} className="desk relative">
      <div className="desk-slips">
        {slips.map((slip, i) => {
          const [before, found, after] = slip.text.split(/\[\[|\]\]/);
          return (
            <article key={slip.kind} data-slip={i} className={`desk-slip desk-slip-${i} ${reading === i ? 'is-read' : ''} ${at >= i * 2 + 2 && at < LAST ? 'is-done' : ''}`}>
              <p className="text-xs text-[#54615d]">{slip.kind}</p>
              {slip.head && <p className="mt-1.5 font-semibold">{slip.head}</p>}
              {slip.sub && <p className="text-sm text-[#54615d]">{slip.sub}</p>}
              <p className="mt-1.5 text-[.9375rem] leading-relaxed">{before}<mark className={at > i * 2 ? 'is-on' : ''}>{found}</mark>{after}</p>
            </article>
          );
        })}
      </div>
      <div className="desk-list">
        <p className="text-lg font-semibold pb-3 border-b-2 border-[#141c1a]">{t('home.scene.list', language)}</p>
        <ul>
          {rows.map((row, i) => (
            <li key={row.kind} className="border-b border-[#d9dfdd] h-[4.25rem] flex items-center">
              <div data-row={i} className={`desk-row w-full flex items-center gap-3 ${row.filed ? 'is-filed' : ''}`}>
                <span className="w-4 h-4 rounded-[4px] border border-[#84918d] flex-shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-grow"><span className="block font-medium truncate">{row.task}</span><span className="block text-sm text-[#54615d] truncate">{row.who}</span></span>
                <span className={`text-sm whitespace-nowrap ${row.tone ? 'marked font-medium' : 'text-[#54615d]'}`}>{row.due}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div aria-hidden="true" className="desk-monitor">
        {['opacity-15', 'desk-trace'].map(look => (
          <svg key={look} viewBox="0 0 1200 72" preserveAspectRatio="none" className={`absolute inset-0 w-full h-full ${look}`}
            style={look === 'desk-trace' ? { clipPath: `inset(0 ${100 - (at / LAST) * 100}% 0 0)`, transitionDuration: `${at === 0 ? 0 : at % 2 ? READ_MS : FILE_MS}ms` } : undefined}>
            <path d={HEARTBEATS} fill="none" stroke="rgb(var(--color-marker))" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </svg>
        ))}
      </div>
      <span ref={flyer} aria-hidden="true" className="absolute left-0 top-0 z-20 rounded-[3px] bg-marker opacity-0 pointer-events-none" />
      {!still && <button onClick={() => setPlaying(!playing)} className="desk-pause btn btn-ghost btn-icon" aria-label={label} title={label}>
        {playing ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
      </button>}
    </div>
  );
};
