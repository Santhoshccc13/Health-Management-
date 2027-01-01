import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F8F7] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#DFE6E3] rounded-2xl p-6">
            <h1 className="text-lg font-semibold text-[#0F1F1B]">HealthPulse encountered an issue</h1>
            <p className="mt-2 text-sm text-[#4D5E59] leading-relaxed">
              Your locally saved records remain intact. Reload to restore your workspace.
            </p>
            <p className="mt-3 text-xs font-mono bg-[#EEF2F0] text-[#4D5E59] rounded-lg p-3 break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors"
            >
              Reload HealthPulse
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
