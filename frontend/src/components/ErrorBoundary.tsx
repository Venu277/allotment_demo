import React from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Intentionally omit raw error details from the user-facing fallback UI.
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-[var(--surface-bg)] px-6 text-[var(--text-primary)]">
          <div className="surface-card max-w-md rounded-3xl p-8 text-center">
            <h1 className="text-xl font-semibold tracking-tight">Something went wrong</h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              An unexpected display error interrupted this view. Please reload to continue safely.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[var(--text-primary)] px-5 py-2.5 text-xs font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-88"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload Page
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
