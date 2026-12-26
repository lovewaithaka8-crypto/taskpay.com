import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('TASKPAY ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let displayMessage = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          displayMessage = `${parsed.error} (${parsed.operationType || 'operation'} on ${parsed.path || 'resource'})`;
        }
      } catch {
        // Not a JSON error string
      }

      return (
        <div className="min-h-screen bg-[#050A12] text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-lg w-full glass-surface rounded-2xl p-8">
            <h1 className="text-xl font-bold text-[#F8FAFC] mb-2">Something went wrong</h1>
            <p className="text-sm text-[#94A3B8] mb-6 leading-relaxed">{displayMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] font-semibold text-sm hover:bg-[#00c47d] transition-colors cursor-pointer"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
