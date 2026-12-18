import { Component, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="page">
          <div className="panel state-card empty-card">
            <h2>Something went wrong on this page</h2>
            <p>
              The page hit an error. Go back to the scores page, or reload to try again.
            </p>
            <div className="state-actions">
              <Link
                to="/"
                className="btn btn-primary"
                onClick={() => this.setState({ error: null })}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                Back to scores
              </Link>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => window.location.reload()}
              >
                <RefreshCw size={15} aria-hidden="true" />
                Reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
