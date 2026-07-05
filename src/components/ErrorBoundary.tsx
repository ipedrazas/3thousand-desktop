import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches render errors so a single broken view doesn't white-screen the
 * whole app. The fallback keeps the surrounding chrome (sidebar, header)
 * alive when wrapped around MainContent.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Unhandled render error:", error, errorInfo.componentStack);
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <div className="flex-1 flex items-center justify-center p-8 bg-neutral-900">
          <div className="max-w-md text-center">
            <h2 className="text-lg font-medium text-neutral-100 mb-2">
              Something went wrong
            </h2>
            <p className="text-sm text-neutral-400 mb-4">
              This view crashed, but your work on disk is safe. You can try
              again or reload the app.
            </p>
            <pre className="text-xs text-red-400 bg-neutral-800 border border-neutral-700 rounded p-3 mb-4 text-left overflow-x-auto max-h-32">
              {this.state.error.message}
            </pre>
            <div className="flex justify-center gap-3">
              <button
                onClick={this.handleReset}
                className="px-4 py-1.5 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded transition-colors"
              >
                Try again
              </button>
              <button
                onClick={() => {
                  window.location.reload();
                }}
                className="px-4 py-1.5 text-sm bg-neutral-700 hover:bg-neutral-600 text-neutral-200 rounded transition-colors"
              >
                Reload app
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
