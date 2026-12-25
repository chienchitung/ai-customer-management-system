import React, { Suspense, lazy, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { ArrowLeft, Moon, Languages, Download, CircleHelp } from 'lucide-react';
import { Customer, CustomerStatus, InteractionType, Meeting } from '../types';
import CustomerDashboard from './CustomerDashboard';
import { WelcomeScreen } from './customers/WelcomeScreen';
import AddCustomerModal from './AddCustomerModal';
import TodayView from './TodayView';
import { CloseReasonModal, CompleteActionModal, SmartCaptureModal, ShortcutsModal } from './Dialogs';
import { DocumentAgentModal } from './DocumentAgentModal';
import { AccessCodeDialog } from './AccessCodeDialog';
import { useToast } from './Toast';
import { useConfirm } from './ConfirmDialog';
import { AddMenu, BottomNav, SettingsMenu, SyncBadge, SettingsSection } from './AppChrome';
import { CommandPalette, Sidebar } from './Shell';
import { ViewListIcon, ViewGridIcon, PlusIcon, PasteIcon, SearchIcon, DocumentIcon, CalendarIcon } from './icons';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useDueReminders } from '../hooks/useDueReminders';
import { DriveActions, DriveBanner, DriveSignIn, useDriveActions } from './DriveAccount';
import { DriveSync, driveAvailable, useDriveSync } from '../hooks/useDriveSync';
import { useCustomerStore } from '../hooks/useCustomerStore';
import { isCloud } from '../lib/supabase';
import { t, tf } from '../localization';
import { generateId } from '../lib/ids';
import { todayISO } from '../lib/dates';
import { buildWorkList } from '../lib/insights';
import { createDemoCustomers, isDemoCustomer } from '../data/demo';
import { Prefs, exportJSON, exportCSV, downloadFile, parseCustomers, takeUnreadableData } from '../lib/storage';
import { CurrencyControls } from './Currency';
import { MeetingDraft, MeetingModal, MeetingOutcomeModal } from './calendar/MeetingModal';
import { ErrorBoundary } from './ErrorBoundary';
import { useCustomerActions } from '../hooks/useCustomerActions';

// Loaded on first use, to keep the first page small.
const AnalyticsDashboard = lazy(() => import('./AnalyticsDashboard'));
const CalendarPage = lazy(() => import('./calendar/CalendarPage'));
const SettingsPage = lazy(() => import('./SettingsPage'));
const ImportCsvModal = lazy(() => import('./ImportCsvModal'));

const DEMO_BANNER_KEY = 'aicms.demoBannerHidden';

const ViewSkeleton = () => (
  <div className="space-y-3 max-w-5xl mx-auto" aria-busy="true">
    {[0, 1, 2, 3].map(i => <div key={i} className="h-16 rounded-lg bg-secondary animate-pulse" />)}
  </div>
);

const isTypingTarget = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

const LEGACY_KEY = 'aicms.customers.v1';

/** Customers saved in this browser before cloud sign-in (local mode), if any. */
const readLegacyCustomers = (): Customer[] => {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    return raw ? parseCustomers(raw) ?? [] : [];
  } catch {
    return [];
  }
};

interface WorkspaceProps {
  prefs: Prefs;
  updatePrefs: (patch: Partial<Prefs>) => void;
  userId: string | null;
  userEmail: string | null;
  onSignOut: () => void;
}

/** Owns the customer data. With Google sign-in set up, nothing but the sign-in page shows until the user is signed in. */
export const Workspace: React.FC<WorkspaceProps> = props => {
  const { prefs: { language }, updatePrefs, userId } = props;
  const store = useCustomerStore(userId, () => createDemoCustomers(language));
  const drive = useDriveSync(store.customers, store.setCustomers); // after the store: it relies on the store's effects running first
  const driveActions = useDriveActions(drive, language);
  if (driveAvailable && !drive.account) {
    return <DriveSignIn actions={driveActions} language={language} onToggleLanguage={() => updatePrefs({ language: language === 'en' ? 'zh' : 'en' })} />;
  }
  return <WorkspaceView {...props} store={{ ...store, loaded: store.loaded && drive.ready }} drive={drive} driveActions={driveActions} />;
};

interface WorkspaceViewProps extends WorkspaceProps { store: ReturnType<typeof useCustomerStore>; drive: DriveSync; driveActions: DriveActions }

/** The signed-in workspace, with all dialogs. */
const WorkspaceView: React.FC<WorkspaceViewProps> = ({ prefs, updatePrefs, userEmail, onSignOut, store, drive, driveActions }) => {
  const toast = useToast();
  const confirm = useConfirm();
  const { language, theme, viewMode, mainView, isAIAssistantOpen } = prefs;
  // Below 1280px the expanded sidebar would squeeze the content, so it shows as an icon rail.
  const isWideScreen = useMediaQuery('(min-width: 1280px)');
  const sidebarCollapsed = prefs.sidebarCollapsed || !isWideScreen;
  // With room for it the assistant stays open beside the customer. On smaller screens it covers
  // the page, so it opens only when asked for and closes with the customer.
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const isPhone = useMediaQuery('(max-width: 639px)');
  const [aiSheetOpen, setAiSheetOpen] = useState(false);
  const aiOpen = isDesktop ? isAIAssistantOpen : aiSheetOpen;
  const setAiOpen = (open: boolean) => (isDesktop ? updatePrefs({ isAIAssistantOpen: open }) : setAiSheetOpen(open));
  const { customers, setCustomers } = store;
  const [legacy, setLegacy] = useState<Customer[]>(() => (isCloud ? readLegacyCustomers() : []));

  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  useEffect(() => setAiSheetOpen(false), [selectedCustomerId, mainView]);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [customerToEdit, setCustomerToEdit] = useState<Customer | null>(null);
  const [prefill, setPrefill] = useState<Partial<Customer> | null>(null);
  const pendingInteraction = useRef<string | undefined>(undefined);
  const [isCaptureOpen, setIsCaptureOpen] = useState(false);
  // undefined = closed; null = open without a customer; string = opened from that customer's page.
  const [docAgentFor, setDocAgentFor] = useState<string | null | undefined>(undefined);
  const [meetingDraft, setMeetingDraft] = useState<MeetingDraft | null>(null);
  const [outcomeFor, setOutcomeFor] = useState<{ customerId: string; meeting: Meeting } | null>(null);
  const openOutcome = useCallback((customerId: string, meeting: Meeting) => { setMeetingDraft(null); setOutcomeFor({ customerId, meeting }); }, []);
  const [closePrompt, setClosePrompt] = useState<{ id: string; status: CustomerStatus } | null>(null);
  const [completeId, setCompleteId] = useState<string | null>(null);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isImportCsvOpen, setIsImportCsvOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (store.localSaveFailed) toast(t('data.saveFailed', language), { tone: 'error' });
  }, [store.localSaveFailed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const raw = takeUnreadableData();
    if (raw) toast(t('data.recovered', language), { tone: 'error', actionLabel: t('data.downloadCopy', language), onAction: () => downloadFile(`customers-original-${todayISO()}.json`, raw, 'application/json') });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openToday = useCallback(() => { setSettingsSection(null); updatePrefs({ mainView: 'today' }); }, [updatePrefs]);
  useDueReminders(customers, prefs.dueReminders, language, openToday, store.loaded);

  const todayCount = useMemo(
    () => buildWorkList(customers, todayISO()).filter(i => i.kind === 'overdue' || i.kind === 'dueToday').length,
    [customers],
  );

  const selectedCustomer = useMemo(
    () => customers.find(c => c.id === selectedCustomerId) || null,
    [selectedCustomerId, customers],
  );

  // Select the first customer on desktop when entering management with nothing selected.
  useEffect(() => {
    if (mainView === 'management' && !selectedCustomerId && customers.length && window.innerWidth >= 1024) {
      setSelectedCustomerId(customers[0].id);
    }
  }, [mainView, store.loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const {
    updateCustomer, handleAddInteraction, handleUpdateInteraction, handleDeleteInteraction, handleUpdateCustomer,
    handleSetNextAction, handleSnooze, completeAction, handleDeleteCustomers, handleBulkUpdate, handleMoveCustomer, changeWithUndo,
    handleSaveMeeting, handleDeleteMeeting, handleLogMeeting,
  } = useCustomerActions(customers, setCustomers, language, setClosePrompt);

  // ---------- Customer modal ----------

  // Callers may pass a stage (kanban column) or be wired straight to onClick, which passes
  // the click event — only accept a real stage, otherwise default to Lead.
  const openAddModal = useCallback((status?: unknown) => {
    const stage = Object.values(CustomerStatus).includes(status as CustomerStatus) ? (status as CustomerStatus) : CustomerStatus.LEAD;
    setCustomerToEdit(null);
    setPrefill({ status: stage });
    setSettingsSection(null);
    pendingInteraction.current = undefined;
    setIsCustomerModalOpen(true);
  }, []);

  const openEditModal = useCallback((customer: Customer) => {
    setCustomerToEdit(customer);
    setPrefill(null);
    setIsCustomerModalOpen(true);
  }, []);

  const closeCustomerModal = () => {
    setIsCustomerModalOpen(false);
    setCustomerToEdit(null);
    setPrefill(null);
  };

  const handleSaveCustomer = (data: Partial<Customer>, customerId?: string) => {
    if (customerId) {
      handleUpdateCustomer(customerId, data);
    } else {
      const today = todayISO();
      const summary = pendingInteraction.current;
      const newCustomer: Customer = {
        id: generateId(),
        interactions: summary ? [{ id: generateId(), type: InteractionType.NOTE, date: today, summary }] : [],
        status: CustomerStatus.LEAD,
        lastContact: today,
        createdAt: today,
        statusHistory: [{ status: data.status ?? CustomerStatus.LEAD, date: today }],
        name: data.name!,
        company: data.company!,
        email: data.email ?? '',
        ...data,
      };
      pendingInteraction.current = undefined;
      setCustomers(prev => [newCustomer, ...prev]);
      setSelectedCustomerId(newCustomer.id);
      updatePrefs({ mainView: 'management' });
    }
    closeCustomerModal();
  };

  const handleExtracted = (data: Partial<Customer>, interactionSummary?: string) => {
    setIsCaptureOpen(false);
    setCustomerToEdit(null);
    setPrefill(data);
    pendingInteraction.current = interactionSummary;
    setIsCustomerModalOpen(true);
  };

  // ---------- Data menu ----------

  const stamp = () => todayISO();
  const handleImport = async (file: File) => {
    const list = parseCustomers(await file.text());
    if (!list) return toast(t('data.importFail', language), { tone: 'error' });
    if (!(await confirm(tf('data.confirmImport', language, { n: list.length }), { danger: true }))) return;
    changeWithUndo(list, tf('data.importOk', language, { n: list.length }));
    setSelectedCustomerId(null);
  };

  // ---------- Navigation & shortcuts ----------

  const openCustomer = useCallback((id: string) => {
    setSettingsSection(null);
    setSelectedCustomerId(id);
    updatePrefs({ mainView: 'management', viewMode: 'list' });
  }, [updatePrefs]);

  const loadDemo = () => { dismissDemoBanner(false); setCustomers(prev => [...createDemoCustomers(language), ...prev]); };

  // Demo customers are clearly marked and can be removed in one step, keeping the user's own data.
  const demoCount = customers.filter(isDemoCustomer).length;
  const [demoBannerHidden, setDemoBannerHidden] = useState(() => { try { return localStorage.getItem(DEMO_BANNER_KEY) === '1'; } catch { return false; } });
  const dismissDemoBanner = (hidden: boolean) => {
    setDemoBannerHidden(hidden);
    try { if (hidden) localStorage.setItem(DEMO_BANNER_KEY, '1'); else localStorage.removeItem(DEMO_BANNER_KEY); } catch { /* storage unavailable */ }
  };
  const clearDemo = () => {
    changeWithUndo(customers.filter(c => !isDemoCustomer(c)), tf('demo.cleared', language, { n: demoCount }));
    setSelectedCustomerId(null);
  };

  const resetDemo = async () => {
    if (!(await confirm(t('data.confirmReset', language), { danger: true }))) return;
    changeWithUndo(createDemoCustomers(language), t('data.resetDemo', language));
    setSelectedCustomerId(null);
  };

  const uploadLegacy = () => {
    const existing = new Set(customers.map(c => c.id));
    const toAdd = legacy.filter(c => !existing.has(c.id));
    setCustomers(prev => [...toAdd, ...prev]);
    try { localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
    setLegacy([]);
    toast(tf('migrate.done', language, { n: toAdd.length }));
  };

  const dataItems = [
    { label: t('data.exportJson', language), onClick: () => downloadFile(`customers-${stamp()}.json`, exportJSON(customers), 'application/json') },
    { label: t('data.exportCsv', language), onClick: () => downloadFile(`customers-${stamp()}.csv`, exportCSV(customers), 'text/csv;charset=utf-8') },
    { label: t('data.importCsv', language), onClick: () => setIsImportCsvOpen(true) },
    { label: t('data.importJson', language), onClick: () => fileInput.current?.click() },
    { label: t('data.resetDemo', language), onClick: resetDemo, danger: true },
  ];

  const anyModalOpen = isCustomerModalOpen || isCaptureOpen || docAgentFor !== undefined || !!meetingDraft || !!outcomeFor || !!closePrompt || !!completeId || isShortcutsOpen || isPaletteOpen || isImportCsvOpen;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen(open => !open);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || anyModalOpen || isTypingTarget(e.target)) return;
      const focus = (id: string) => setTimeout(() => document.getElementById(id)?.focus(), 50);
      switch (e.key) {
        case 'n': case 'N': e.preventDefault(); openAddModal(); break;
        case '/': e.preventDefault(); setSettingsSection(null); updatePrefs({ mainView: 'management', viewMode: 'list' }); focus('customer-search'); break;
        case 'l': case 'L': if (selectedCustomerId) { e.preventDefault(); setSettingsSection(null); updatePrefs({ mainView: 'management', viewMode: 'list' }); focus('interaction-log-input'); } break;
        case '1': setSettingsSection(null); updatePrefs({ mainView: 'today' }); break;
        case '2': setSettingsSection(null); updatePrefs({ mainView: 'management' }); break;
        case '3': setSettingsSection(null); updatePrefs({ mainView: 'calendar' }); break;
        case '4': setSettingsSection(null); updatePrefs({ mainView: 'dashboard' }); break;
        case '?': setIsShortcutsOpen(true); break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [anyModalOpen, selectedCustomerId, openAddModal, updatePrefs]);

  const outcomeCustomer = outcomeFor ? customers.find(c => c.id === outcomeFor.customerId) : undefined;
  const closeTarget = closePrompt ? customers.find(c => c.id === closePrompt.id) ?? null : null;
  const toggleTheme = () => updatePrefs({ theme: theme === 'light' ? 'dark' : 'light' });
  const toggleLanguage = () => updatePrefs({ language: language === 'en' ? 'zh' : 'en' });

  const paletteActions = [
    { id: 'a-new', label: t('shell.newCustomer', language), hint: 'N', icon: <PlusIcon className="w-4 h-4" />, run: openAddModal },
    { id: 'a-capture', label: t('capture.button', language), icon: <PasteIcon className="w-4 h-4" />, run: () => setIsCaptureOpen(true) },
    { id: 'a-document', label: t('docAgent.button', language), icon: <DocumentIcon className="w-4 h-4" />, run: () => setDocAgentFor(null) },
    { id: 'a-meeting', label: t('meetings.schedule', language), icon: <CalendarIcon className="w-4 h-4" />, run: () => setMeetingDraft({}) },
    { id: 'a-theme', label: t('shell.toggleTheme', language), icon: <Moon className="w-4 h-4" />, run: toggleTheme },
    { id: 'a-lang', label: t('shell.toggleLanguage', language), icon: <Languages className="w-4 h-4" />, run: toggleLanguage },
    ...dataItems.filter(d => !d.danger).map((d, i) => ({ id: `a-data-${i}`, label: d.label, icon: <Download className="w-4 h-4" />, run: d.onClick })),
    { id: 'a-help', label: t('shortcuts.title', language), hint: '?', icon: <CircleHelp className="w-4 h-4" />, run: () => setIsShortcutsOpen(true) },
  ];

  const settingsProps = {
    language, userEmail: userEmail ?? drive.account?.email ?? null,
    onOpenSettings: setSettingsSection,
    onShowShortcuts: () => setIsShortcutsOpen(true),
    onSignOut: drive.account ? driveActions.signOut : onSignOut,
  };

  const pageTitle = settingsSection ? (language === 'zh' ? '設定' : 'Settings') : t(`shell.titles.${mainView}`, language);
  // Below 1024px a customer covers the list; the way back is in the page header.
  const showBack = mainView === 'management' && !settingsSection && !!selectedCustomer && (viewMode === 'list' || isPhone);

  const viewToggle = (
    <div className="hidden sm:flex items-center h-9 p-[3px] gap-0.5 rounded-md bg-secondary">
      {([['list', 'buttons.listView', <ViewListIcon key="l" className="w-4 h-4" />], ['kanban', 'buttons.kanbanView', <ViewGridIcon key="k" className="w-4 h-4" />]] as const).map(([mode, label, icon]) => (
        <button
          key={mode}
          onClick={() => updatePrefs({ viewMode: mode })}
          aria-pressed={viewMode === mode}
          title={t(label, language)}
          aria-label={t(label, language)}
          className={`h-7 w-8 flex items-center justify-center rounded transition-colors ${viewMode === mode ? 'bg-surface text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
        >
          {icon}
        </button>
      ))}
    </div>
  );

  return (
    <div className="app-height bg-background font-sans flex overflow-hidden text-text-primary">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] btn btn-primary">
        {language === 'zh' ? '跳到主要內容' : 'Skip to main content'}
      </a>
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={isWideScreen ? () => updatePrefs({ sidebarCollapsed: !prefs.sidebarCollapsed }) : undefined}
        view={settingsSection ? undefined : mainView}
        onChange={v => { setSettingsSection(null); updatePrefs({ mainView: v }); }}
        todayCount={todayCount}
        customerCount={customers.length}
        language={language}
        onOpenPalette={() => setIsPaletteOpen(true)}
        onNewCustomer={openAddModal}
        onCapture={() => setIsCaptureOpen(true)}
        onReadDocument={() => setDocAgentFor(null)}
        footer={
          <div className="space-y-2 border-t border-border pt-3">
            <div className={sidebarCollapsed ? 'hidden' : 'px-2 flex items-center justify-between'}><span className="text-xs font-medium text-text-secondary">{language === 'zh' ? '資料狀態' : 'Data status'}</span><SyncBadge status={store.status} drive={drive.account ? drive.status : undefined} onRetry={store.retry} language={language} /></div>
            <SettingsMenu {...settingsProps} variant={sidebarCollapsed ? 'icon' : 'account'} />
          </div>
        }
      />

      <div className="flex-grow min-w-0 flex flex-col bg-background overflow-hidden">
        <header className="h-14 md:h-16 flex-shrink-0 border-b border-border bg-surface pl-4 pr-2 md:px-8 flex items-center gap-1 sm:gap-2">
          {showBack && <button onClick={() => setSelectedCustomerId(null)} className="lg:hidden btn btn-ghost btn-icon -ml-3" aria-label={t('allCustomers', language)}><ArrowLeft className="w-5 h-5" /></button>}
          <h1 className="flex-grow min-w-0 text-lg md:text-xl font-semibold truncate">{pageTitle}</h1>
          <span className="hidden sm:inline md:hidden"><SyncBadge status={store.status} drive={drive.account ? drive.status : undefined} onRetry={store.retry} language={language} /></span>
          {/* The dashboard and settings show the full controls, with the rate details. */}
          {(mainView === 'today' || mainView === 'management') && !settingsSection && <div className={`hidden mr-1 ${showBack ? 'lg:block' : 'md:block'}`}><CurrencyControls language={language} compact /></div>}
          {mainView === 'management' && !settingsSection && viewToggle}
          {mainView === 'management' && !settingsSection && (
            <button
              onClick={() => setAiOpen(!aiOpen)}
              aria-pressed={aiOpen}
              title={t('buttons.toggleAI', language)}
              className={`btn hidden lg:inline-flex ${aiOpen ? 'btn-secondary text-primary' : 'btn-secondary'}`}
            >
              {t('aiAssistant', language)}
            </button>
          )}
          <button onClick={() => setIsPaletteOpen(true)} className="btn btn-ghost btn-icon md:hidden" aria-label={t('shell.search', language)}>
            <SearchIcon className="w-5 h-5" />
          </button>
          <AddMenu language={language} actions={[
            { label: t('shell.newCustomer', language), icon: <PlusIcon className="w-4 h-4" />, run: openAddModal },
            { label: t('meetings.schedule', language), icon: <CalendarIcon className="w-4 h-4" />, run: () => setMeetingDraft({}) },
            { label: t('capture.button', language), icon: <PasteIcon className="w-4 h-4" />, run: () => setIsCaptureOpen(true) },
            { label: t('docAgent.button', language), icon: <DocumentIcon className="w-4 h-4" />, run: () => setDocAgentFor(null) },
          ]} />
          <button onClick={() => openAddModal()} className={`btn hidden md:inline-flex ${mainView === 'calendar' && !settingsSection ? 'btn-secondary' : 'btn-primary'}`} aria-label={t('addNewCustomer', language)} title={`${t('addNewCustomer', language)} (N)`}>
            <PlusIcon className="w-4 h-4" /><span className="hidden sm:inline">{t('shell.newCustomer', language)}</span>
          </button>
          <span className="md:hidden"><SettingsMenu {...settingsProps} /></span>
          <input ref={fileInput} type="file" accept="application/json,.json" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) handleImport(f); e.target.value = ''; }} />
        </header>

        <DriveBanner drive={drive} actions={driveActions} language={language} />
        {demoCount > 0 && !demoBannerHidden && store.loaded && !settingsSection && mainView === 'today' && (
          <div className="border-b border-border bg-secondary px-4 md:px-8 py-1 flex items-center gap-x-1 text-[13px]" role="status">
            <span className="flex-grow min-w-0">{tf('demo.banner', language, { n: demoCount })}</span>
            <button onClick={clearDemo} className="btn btn-ghost btn-sm text-text-primary underline underline-offset-4">{t('demo.clear', language)}</button>
            <button onClick={() => dismissDemoBanner(true)} className="btn btn-ghost btn-sm -mr-2">{t('demo.keep', language)}</button>
          </div>
        )}
        {legacy.length > 0 && store.loaded && (
          <div className="border-b border-border bg-primary/5 px-4 md:px-6 py-2 flex flex-wrap items-center gap-3 text-sm" role="status">
            <span className="flex-grow">{tf('migrate.found', language, { n: legacy.length })}</span>
            <button onClick={uploadLegacy} className="btn btn-primary btn-sm">{t('migrate.import', language)}</button>
            <button onClick={() => setLegacy([])} className="btn btn-ghost btn-sm">{t('migrate.dismiss', language)}</button>
          </div>
        )}

        <main id="main-content" tabIndex={-1} className={`flex-grow min-h-0 outline-none ${mainView === 'management' && !settingsSection && customers.length > 0 ? 'pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0' : 'px-4 md:px-8 pt-5 md:pt-8 pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0'}`}>
          <div key={mainView} className="animate-fade-in h-full">
            <ErrorBoundary language={language}><Suspense fallback={<ViewSkeleton />}>
            {settingsSection ? <SettingsPage section={settingsSection} onSection={setSettingsSection} language={language} theme={theme} userEmail={userEmail} drive={drive} driveActions={driveActions} onLanguage={language => updatePrefs({ language })} onTheme={theme => updatePrefs({ theme })} dueReminders={prefs.dueReminders} onDueReminders={on => updatePrefs({ dueReminders: on })} dataItems={dataItems} onBack={() => setSettingsSection(null)} /> : !store.loaded ? (
              <ViewSkeleton />
            ) : customers.length === 0 ? (
              <WelcomeScreen onOpenAddCustomerModal={openAddModal} onOpenCapture={() => setIsCaptureOpen(true)} onLoadDemo={loadDemo} language={language} />
            ) : (<>
            {mainView === 'today' && (
              <TodayView
                customers={customers}
                language={language}
                onOpenCustomer={openCustomer}
                onComplete={id => setCompleteId(id)}
                onSnooze={handleSnooze}
                onSetNextAction={handleSetNextAction}
                onOpenMeeting={setMeetingDraft}
                onLogMeeting={openOutcome}
              />
            )}
            {mainView === 'management' && (
              <CustomerDashboard
                viewMode={viewMode}
                customers={customers}
                selectedCustomer={selectedCustomer}
                onSelectCustomer={setSelectedCustomerId}
                onAddInteraction={handleAddInteraction}
                onUpdateInteraction={handleUpdateInteraction}
                onDeleteInteraction={handleDeleteInteraction}
                onReadDocument={id => setDocAgentFor(id)}
                onOpenMeeting={setMeetingDraft}
                onLogMeeting={openOutcome}
                onUpdateCustomer={handleUpdateCustomer}
                onOpenAddCustomerModal={openAddModal}
                onEditCustomer={openEditModal}
                language={language}
                isAIAssistantOpen={aiOpen}
                onOpenAIAssistant={() => setAiOpen(true)}
                onCloseAIAssistant={() => setAiOpen(false)}
                onMoveCustomer={handleMoveCustomer}
                onSetNextAction={handleSetNextAction}
                onSnooze={handleSnooze}
                onCompleteAction={id => setCompleteId(id)}
                onDeleteCustomers={handleDeleteCustomers}
                onBulkUpdate={handleBulkUpdate}
              />
            )}
            {mainView === 'calendar' && <CalendarPage customers={customers} language={language} onOpenCustomer={openCustomer} onOpenMeeting={setMeetingDraft} />}
            {mainView === 'dashboard' && <AnalyticsDashboard customers={customers} language={language} />}
            </>)}
            </Suspense></ErrorBoundary>
          </div>
        </main>
      </div>

      <BottomNav view={settingsSection ? undefined : mainView} onChange={v => {
        // Tapping the current tab goes back to the list, as phone apps do.
        if (v === 'management' && mainView === 'management') setSelectedCustomerId(null);
        setSettingsSection(null); updatePrefs({ mainView: v }); }} todayCount={todayCount} language={language} />

      {isImportCsvOpen && <ErrorBoundary language={language}><Suspense fallback={null}>
      <ImportCsvModal
        isOpen={isImportCsvOpen}
        onClose={() => setIsImportCsvOpen(false)}
        existing={customers}
        language={language}
        onImport={imported => {
          changeWithUndo([...imported, ...customers], tf('data.importOk', language, { n: imported.length }));
          setIsImportCsvOpen(false);
          setSettingsSection(null);
          updatePrefs({ mainView: 'management' });
        }}
      />
      </Suspense></ErrorBoundary>}
      {isPaletteOpen && <CommandPalette
        isOpen
        onClose={() => setIsPaletteOpen(false)}
        customers={customers}
        language={language}
        onOpenCustomer={openCustomer}
        onNavigate={v => { setSettingsSection(null); updatePrefs({ mainView: v }); }}
        actions={paletteActions}
      />}

      <AddCustomerModal
        isOpen={isCustomerModalOpen}
        onClose={closeCustomerModal}
        onSave={handleSaveCustomer}
        customerToEdit={customerToEdit}
        prefill={prefill}
        existing={customers}
        onOpenExisting={id => { closeCustomerModal(); openCustomer(id); }}
        language={language}
      />
      <SmartCaptureModal isOpen={isCaptureOpen} onClose={() => setIsCaptureOpen(false)} onExtracted={handleExtracted} language={language} />
      {meetingDraft && (
        <MeetingModal
          draft={meetingDraft} customers={customers} language={language}
          onClose={() => setMeetingDraft(null)}
          onSave={(id, meeting) => { handleSaveMeeting(id, meeting); setMeetingDraft(null); }}
          onDelete={id => { handleDeleteMeeting(id); setMeetingDraft(null); }}
          onLog={openOutcome}
        />
      )}
      {outcomeCustomer && outcomeFor && (
        <MeetingOutcomeModal
          customer={outcomeCustomer} meeting={outcomeFor.meeting} language={language}
          onClose={() => setOutcomeFor(null)}
          onSave={(summary, next) => { handleLogMeeting(outcomeFor.customerId, outcomeFor.meeting, summary, next); setOutcomeFor(null); }}
        />
      )}
      <AccessCodeDialog language={language} />
      <DocumentAgentModal
        isOpen={docAgentFor !== undefined}
        onClose={() => setDocAgentFor(undefined)}
        customers={customers}
        customerId={docAgentFor}
        language={language}
        onApply={updated => {
          changeWithUndo(customers.map(c => (c.id === updated.id ? updated : c)), tf('docAgent.applied', language, { name: updated.name }));
          setDocAgentFor(undefined);
          openCustomer(updated.id);
        }}
        onCreateCustomer={(prefill, logText) => {
          setDocAgentFor(undefined);
          handleExtracted(prefill, logText);
        }}
      />
      <CloseReasonModal
        customer={closeTarget}
        status={closePrompt?.status ?? null}
        language={language}
        onSkip={() => setClosePrompt(null)}
        onSave={reason => {
          if (closePrompt) updateCustomer(closePrompt.id, c => ({ ...c, closedReason: reason, nextAction: undefined }));
          setClosePrompt(null);
        }}
      />
      <CompleteActionModal customer={completeId ? customers.find(c => c.id === completeId) ?? null : null} onClose={() => setCompleteId(null)} onComplete={(id, log, next) => { completeAction(id, log, next); setCompleteId(null); }} language={language} />
      <ShortcutsModal isOpen={isShortcutsOpen} onClose={() => setIsShortcutsOpen(false)} language={language} />
    </div>
  );
};
