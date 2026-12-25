import React from 'react';
import { t } from '../localization';

/**
 * Shows a reload prompt instead of a blank page when a view crashes, or when its code can no longer
 * be downloaded because a new version was deployed while this tab was open.
 */
export class ErrorBoundary extends React.Component<{ language: 'en' | 'zh'; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error('View crashed:', error); }

  render() {
    if (!this.state.failed) return this.props.children;
    const { language } = this.props;
    return (
      <div role="alert" className="h-full flex flex-col items-center justify-center gap-4 text-center p-6">
        <p className="text-sm text-text-secondary max-w-sm">{t('crash.message', language)}</p>
        <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">{t('crash.reload', language)}</button>
      </div>
    );
  }
}
