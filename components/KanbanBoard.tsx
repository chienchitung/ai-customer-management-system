import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DealAmount, useCurrency, useSecondAmount } from './Currency';
import { convertMoney, formatMoney } from '../lib/currency';
import { nearestSlot } from '../lib/boardDrop';
import { Customer, CustomerStatus } from '../types';
import { t, translateStatus } from '../localization';
import { todayISO } from '../lib/dates';
import { formatDate } from '../lib/format';
import { StageMeter } from './ui';

interface KanbanBoardProps {
  customers: Customer[];
  /** newIndex counts the cards of that column without the moved one. */
  onMoveCustomer: (id: string, newStatus: CustomerStatus, newIndex: number) => void;
  onOpenCustomer: (id: string) => void;
  language: 'en' | 'zh';
}

type Slot = { status: CustomerStatus; index: number };
type Drag = { customer: Customer; width: number; height: number };

const COLUMNS = Object.values(CustomerStatus);
/** Below this distance a press is a click, not a drag. */
const DRAG_DISTANCE = 5;
const GAP = 8;
const EDGE = 48;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const CardBody: React.FC<{ customer: Customer; language: 'en' | 'zh'; today: string }> = ({ customer, language, today }) => {
  const next = customer.nextAction;
  const due = next?.dueDate;
  return (
    <>
      <button type="button" draggable={false} className="block w-full text-left font-medium text-sm truncate">{customer.name}</button>
      <p className="text-xs text-text-secondary truncate">{customer.company}</p>
      {customer.dealValue ? <p className="mt-2 text-xs font-medium tabular-nums"><DealAmount customer={customer} /></p> : null}
      {next?.description && (
        <div className="mt-2 pt-2 border-t border-border text-xs">
          <p className="line-clamp-2 break-words">{next.description}</p>
          {due && <p className={`mt-1 w-fit whitespace-nowrap ${due < today ? 'text-rose-600 dark:text-rose-400 font-medium' : due === today ? 'marked font-medium' : 'text-text-secondary'}`}>{formatDate(due, language)}</p>}
        </div>
      )}
    </>
  );
};

/** One column per deal stage. Click a card to open the customer, drag it to change its stage or place. */
const KanbanBoard: React.FC<KanbanBoardProps> = ({ customers, onMoveCustomer, onOpenCustomer, language }) => {
  const fx = useCurrency();
  const second = useSecondAmount();
  const today = todayISO();

  const [drag, setDrag] = useState<Drag | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const floating = useRef<HTMLDivElement>(null);
  const lists = useRef(new Map<CustomerStatus, HTMLUListElement>());
  const cards = useRef(new Map<string, HTMLLIElement>());
  /** Ends the drag in progress; set while the mouse button is down. */
  const stop = useRef<(() => void) | null>(null);
  const wasDragged = useRef(false);
  /** Where the card was let go, so that it glides into place from there. */
  const released = useRef<{ id: string; left: number; top: number } | null>(null);

  useEffect(() => () => stop.current?.(), []);

  const findSlot = useCallback((id: string, pointerX: number, cardTop: number): Slot | null => {
    let best: { status: CustomerStatus; list: HTMLUListElement; distance: number } | null = null;
    for (const [status, list] of lists.current) {
      const box = list.getBoundingClientRect();
      const distance = Math.max(box.left - pointerX, pointerX - box.right, 0);
      if (!best || distance < best.distance) best = { status, list, distance };
    }
    if (!best) return null;
    const heights = [...best.list.querySelectorAll<HTMLElement>('[data-card]')].filter(el => el.dataset.card !== id).map(el => el.offsetHeight);
    const listTop = best.list.getBoundingClientRect().top - best.list.scrollTop;
    return { status: best.status, index: nearestSlot(heights, cardTop - listTop, GAP) };
  }, []);

  const startPress = (e: React.PointerEvent<HTMLLIElement>, customer: Customer) => {
    // On touch screens a swipe scrolls; the "move to" menu changes the stage there.
    if (e.button !== 0 || e.pointerType === 'touch' || (e.target as HTMLElement).closest('select')) return;
    stop.current?.();
    wasDragged.current = false;
    const box = e.currentTarget.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY };
    const point = { ...start };
    let active = false;
    let frame = 0;
    let current: Slot | null = null;

    const place = () => {
      const left = box.left + point.x - start.x;
      const top = box.top + point.y - start.y;
      if (floating.current) floating.current.style.transform = `translate(${left}px, ${top}px)`;
      const found = findSlot(customer.id, point.x, top);
      if (found && (found.status !== current?.status || found.index !== current.index)) { current = found; setSlot(found); }
    };
    // Runs while dragging, so that holding a card at an edge keeps scrolling.
    const tick = () => {
      const area = board.current?.getBoundingClientRect();
      if (area) {
        if (point.x < area.left + EDGE) board.current!.scrollLeft -= 10;
        else if (point.x > area.right - EDGE) board.current!.scrollLeft += 10;
      }
      const list = current && lists.current.get(current.status);
      if (list) {
        const view = list.getBoundingClientRect();
        if (point.y < view.top + EDGE) list.scrollTop -= 8;
        else if (point.y > view.bottom - EDGE) list.scrollTop += 8;
      }
      place();
      frame = requestAnimationFrame(tick);
    };
    const move = (ev: PointerEvent) => {
      point.x = ev.clientX;
      point.y = ev.clientY;
      if (active || Math.hypot(point.x - start.x, point.y - start.y) < DRAG_DISTANCE) return;
      active = true;
      wasDragged.current = true;
      document.body.style.cursor = 'grabbing';
      current = findSlot(customer.id, start.x, box.top);
      setSlot(current);
      setDrag({ customer, width: box.width, height: box.height });
      frame = requestAnimationFrame(tick);
    };
    const end = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', drop);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', end);
      window.removeEventListener('keydown', key, true);
      document.body.style.cursor = '';
      stop.current = null;
      if (!active) return;
      const at = floating.current?.getBoundingClientRect();
      if (at) released.current = { id: customer.id, left: at.left, top: at.top };
      setDrag(null);
      setSlot(null);
    };
    const drop = () => {
      if (active) place();
      end();
      if (active && current) onMoveCustomer(customer.id, current.status, current.index);
    };
    const key = (ev: KeyboardEvent) => {
      if (!active || ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopPropagation();
      end();
    };
    stop.current = end;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', end);
    window.addEventListener('keydown', key, true);
  };

  // Cards slide to make room instead of jumping, and a released card glides to its place.
  const places = useRef(new Map<string, { list: Element | null; top: number }>());
  useLayoutEffect(() => {
    const still = reducedMotion();
    const next = new Map<string, { list: Element | null; top: number }>();
    for (const [id, el] of cards.current) {
      if (!el.offsetParent) continue;
      const now = { list: el.parentElement, top: el.offsetTop };
      next.set(id, now);
      const from = released.current?.id === id && !drag ? released.current : null;
      const before = places.current.get(id);
      let shift: [number, number] | null = null;
      if (from) { const box = el.getBoundingClientRect(); shift = [from.left - box.left, from.top - box.top]; }
      else if (before && before.list === now.list && before.top !== now.top) shift = [0, before.top - now.top];
      if (shift && !still) el.animate([{ transform: `translate(${shift[0]}px, ${shift[1]}px)` }, { transform: 'none' }], { duration: 160, easing: 'cubic-bezier(.2,.7,.3,1)' });
    }
    if (!drag) released.current = null;
    places.current = next;
  }, [drag, slot, customers]);

  const columnTotal = (list: Customer[]) => {
    const values = list.map(c => (c.dealValue == null ? 0 : convertMoney(c.dealValue, c.dealCurrency || 'USD', fx.currency, fx.rates)));
    if (values.some(v => v === null)) return '—';
    const total = values.reduce<number>((a, b) => a + b!, 0);
    return <>{formatMoney(Math.round(total), fx.currency)}{second(total) && <span className="block">{second(total)}</span>}</>;
  };

  return (
    <div ref={board} className="flex gap-5 overflow-x-auto px-4 md:px-8 py-6 h-full">
      {COLUMNS.map(status => {
        const inColumn = customers.filter(c => c.status === status);
        const others = inColumn.filter(c => c.id !== drag?.customer.id);
        const isTarget = !!drag && slot?.status === status;
        const gap = isTarget ? <li key="gap" aria-hidden="true" data-gap className="flex-shrink-0 rounded-md border border-dashed border-text-secondary bg-secondary" style={{ height: drag.height }} /> : null;
        return (
          <section key={status} aria-label={translateStatus(status, language)} className={`flex-1 min-w-[184px] max-w-[22rem] flex flex-col border-t-[3px] ${status === CustomerStatus.CLOSED_WON ? 'border-won' : status === CustomerStatus.CLOSED_LOST ? 'border-border' : 'border-ink'}`}>
            <div className="py-3">
              <div className="flex items-center gap-2">
                <StageMeter status={status} />
                <h3 className="font-medium text-sm truncate">{translateStatus(status, language)}</h3>
                <span className="text-sm text-text-secondary tabular-nums">{inColumn.length}</span>
              </div>
              <p className="mt-0.5 text-xs text-text-secondary tabular-nums truncate">{columnTotal(inColumn)}</p>
            </div>
            <ul
              ref={el => { if (el) lists.current.set(status, el); else lists.current.delete(status); }}
              className="relative flex-grow min-h-0 overflow-y-auto flex flex-col gap-2 pb-4"
            >
              {inColumn.map(customer => {
                const isDragged = customer.id === drag?.customer.id;
                return (
                  <React.Fragment key={customer.id}>
                    {isTarget && !isDragged && others.indexOf(customer) === slot.index && gap}
                    <li
                      ref={el => { if (el) cards.current.set(customer.id, el); else cards.current.delete(customer.id); }}
                      data-card={customer.id}
                      onPointerDown={e => startPress(e, customer)}
                      onClick={() => { if (!wasDragged.current) onOpenCustomer(customer.id); }}
                      className={`board-card flex-shrink-0 cursor-pointer hover:border-text-secondary ${isDragged ? 'hidden' : ''}`}
                    >
                      <CardBody customer={customer} language={language} today={today} />
                      {/* Touch screens can't drag without blocking scrolling; offer a menu instead. */}
                      <select
                        value=""
                        onClick={e => e.stopPropagation()}
                        onChange={e => {
                          const next = e.target.value as CustomerStatus;
                          if (next) onMoveCustomer(customer.id, next, customers.filter(c => c.status === next).length);
                        }}
                        aria-label={`${t('moveTo', language)} ${customer.name}`}
                        className="coarse-only mt-2 w-full text-xs bg-secondary rounded-md px-2 py-1"
                      >
                        <option value="">{t('moveTo', language)}</option>
                        {COLUMNS.filter(s => s !== status).map(s => <option key={s} value={s}>{translateStatus(s, language)}</option>)}
                      </select>
                    </li>
                  </React.Fragment>
                );
              })}
              {isTarget && slot.index >= others.length && gap}
            </ul>
          </section>
        );
      })}
      {drag && (
        <div ref={floating} aria-hidden="true" className="board-card fixed left-0 top-0 z-50 pointer-events-none border-text-primary shadow-xl" style={{ width: drag.width, height: drag.height, transform: 'translate(-200vw, 0)' }}>
          <CardBody customer={drag.customer} language={language} today={today} />
        </div>
      )}
    </div>
  );
};

export default KanbanBoard;
