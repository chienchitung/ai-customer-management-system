import { useCallback } from 'react';
import { Customer, CustomerStatus, Interaction, InteractionType, Meeting, NextAction } from '../types';
import { t, tf } from '../localization';
import { useToast } from '../components/Toast';
import { generateId } from '../lib/ids';
import { addDays, todayISO } from '../lib/dates';
import { withStatus } from '../lib/insights';
import { undoChange } from '../lib/undo';

const isClosed = (s: CustomerStatus) => s === CustomerStatus.CLOSED_WON || s === CustomerStatus.CLOSED_LOST;

// Keeps interactions newest-first and lastContact in step with the latest one.
const withInteractions = (c: Customer, interactions: Interaction[]): Customer => {
  const sorted = [...interactions].sort((a, b) => b.date.localeCompare(a.date));
  return { ...c, interactions: sorted, lastContact: sorted[0]?.date ?? c.createdAt ?? c.lastContact };
};

/**
 * Every edit to the customer list. Deletes offer an undo; moving a deal to Won or Lost calls
 * onClosed so the workspace can ask for the reason. onClosed must be stable (a state setter).
 */
export const useCustomerActions = (
  customers: Customer[],
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>,
  language: 'en' | 'zh',
  onClosed: (deal: { id: string; status: CustomerStatus }) => void,
) => {
  const toast = useToast();

  const updateCustomer = useCallback((id: string, fn: (c: Customer) => Customer) => {
    setCustomers(prev => prev.map(c => (c.id === id ? fn(c) : c)));
  }, [setCustomers]);

  const handleAddInteraction = useCallback((customerId: string, data: Omit<Interaction, 'id'>) => {
    updateCustomer(customerId, c => ({
      ...c,
      interactions: [{ ...data, id: generateId() }, ...c.interactions],
      lastContact: !c.lastContact || data.date > c.lastContact ? data.date : c.lastContact,
    }));
  }, [updateCustomer]);

  const handleUpdateInteraction = useCallback((customerId: string, interactionId: string, patch: Partial<Omit<Interaction, 'id'>>) => {
    updateCustomer(customerId, c => withInteractions(c, c.interactions.map(i => (i.id === interactionId ? { ...i, ...patch } : i))));
  }, [updateCustomer]);

  const handleDeleteInteraction = useCallback((customerId: string, interactionId: string) => {
    const removed = customers.find(c => c.id === customerId)?.interactions.find(i => i.id === interactionId);
    if (!removed) return;
    updateCustomer(customerId, c => withInteractions(c, c.interactions.filter(i => i.id !== interactionId)));
    toast(t('interactionEdit.deleted', language), {
      actionLabel: t('undo', language),
      onAction: () => updateCustomer(customerId, c => withInteractions(c, [removed, ...c.interactions])),
    });
  }, [customers, updateCustomer, toast, language]);

  const handleUpdateCustomer = useCallback((customerId: string, data: Partial<Omit<Customer, 'id'>>) => {
    if (data.status) {
      const { status, ...rest } = data;
      updateCustomer(customerId, c => ({ ...withStatus(c, status, todayISO()), ...rest }));
      // Saving other fields of an already closed deal must not ask for the reason again.
      if (isClosed(status) && customers.find(c => c.id === customerId)?.status !== status) onClosed({ id: customerId, status });
    } else {
      updateCustomer(customerId, c => ({ ...c, ...data }));
    }
  }, [updateCustomer, customers, onClosed]);

  const handleSetNextAction = useCallback((customerId: string, nextAction: NextAction | undefined) => {
    updateCustomer(customerId, c => ({ ...c, nextAction }));
  }, [updateCustomer]);

  const handleSnooze = useCallback((customerId: string, days: number) => {
    updateCustomer(customerId, c => c.nextAction
      ? { ...c, nextAction: { ...c.nextAction, dueDate: addDays(c.nextAction.dueDate && c.nextAction.dueDate > todayISO() ? c.nextAction.dueDate : todayISO(), days) } }
      : c);
  }, [updateCustomer]);

  const completeAction = (customerId: string, log: { type: InteractionType; summary: string } | null, next: NextAction | null) => {
    if (log) handleAddInteraction(customerId, { ...log, date: todayISO() });
    handleSetNextAction(customerId, next ?? undefined);
  };

  /** Replaces the list and offers to undo just this change; edits made before pressing Undo stay. */
  const changeWithUndo = useCallback((after: Customer[], message: string) => {
    const before = customers;
    setCustomers(after);
    toast(message, { actionLabel: t('undo', language), onAction: () => setCustomers(current => undoChange(before, after, current)) });
  }, [customers, language, toast, setCustomers]);

  const handleDeleteCustomers = useCallback((ids: string[]) => {
    changeWithUndo(customers.filter(c => !ids.includes(c.id)), t('deleted', language));
  }, [customers, language, changeWithUndo]);

  const handleBulkUpdate = useCallback((ids: string[], patch: { status?: CustomerStatus; followUpDays?: number }) => {
    setCustomers(prev => prev.map(c => {
      if (!ids.includes(c.id)) return c;
      let next = c;
      if (patch.status) next = withStatus(next, patch.status, todayISO());
      if (patch.followUpDays !== undefined) {
        next = { ...next, nextAction: { description: next.nextAction?.description || tf('todayView.defaultAction', language, { name: next.name }), dueDate: addDays(todayISO(), patch.followUpDays) } };
      }
      return next;
    }));
  }, [language, setCustomers]);

  const handleSaveMeeting = useCallback((customerId: string, meeting: Meeting) => {
    setCustomers(prev => prev.map(c => {
      const others = (c.meetings ?? []).filter(m => m.id !== meeting.id);
      if (c.id === customerId) return { ...c, meetings: [...others, meeting] };
      return others.length === (c.meetings?.length ?? 0) ? c : { ...c, meetings: others }; // moved to another customer
    }));
  }, [setCustomers]);

  const handleDeleteMeeting = useCallback((meetingId: string) => {
    changeWithUndo(customers.map(c => (c.meetings?.some(m => m.id === meetingId) ? { ...c, meetings: c.meetings.filter(m => m.id !== meetingId) } : c)), t('meetings.deleted', language));
  }, [customers, language, changeWithUndo]);

  /** Records the outcome as an interaction on the meeting's day; an empty next step keeps the current one. */
  const handleLogMeeting = useCallback((customerId: string, meeting: Meeting, summary: string, next: NextAction | null) => {
    updateCustomer(customerId, c => withInteractions({
      ...c,
      meetings: (c.meetings ?? []).map(m => (m.id === meeting.id ? { ...m, logged: true } : m)),
      ...(next ? { nextAction: next } : {}),
    }, [{ id: generateId(), type: InteractionType.MEETING, date: meeting.date, summary: `${meeting.title}: ${summary}` }, ...c.interactions]));
    toast(t('meetings.outcomeSaved', language));
  }, [updateCustomer, toast, language]);

  const handleMoveCustomer = (draggedId: string, newStatus: CustomerStatus, newIndexInColumn: number) => {
    const dragged = customers.find(c => c.id === draggedId);
    if (!dragged) return;
    const statusChanged = dragged.status !== newStatus;
    setCustomers(current => {
      const draggedCustomer = current.find(c => c.id === draggedId);
      if (!draggedCustomer) return current;
      const without = current.filter(c => c.id !== draggedId);
      const column = without.filter(c => c.status === newStatus);
      const before = column[newIndexInColumn];
      const updated = withStatus(draggedCustomer, newStatus, todayISO());
      let insertionIndex: number;
      if (before) insertionIndex = without.findIndex(c => c.id === before.id);
      else if (column.length) insertionIndex = without.findIndex(c => c.id === column[column.length - 1].id) + 1;
      else insertionIndex = without.length;
      const next = [...without];
      next.splice(insertionIndex, 0, updated);
      return next;
    });
    if (statusChanged && isClosed(newStatus)) onClosed({ id: draggedId, status: newStatus });
  };

  return {
    updateCustomer, handleAddInteraction, handleUpdateInteraction, handleDeleteInteraction, handleUpdateCustomer,
    handleSetNextAction, handleSnooze, completeAction, handleDeleteCustomers, handleBulkUpdate, handleMoveCustomer, changeWithUndo,
    handleSaveMeeting, handleDeleteMeeting, handleLogMeeting,
  };
};
