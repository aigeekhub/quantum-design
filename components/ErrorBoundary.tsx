import * as React from 'react';
import { ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo?: ErrorInfo;
}

class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null
    };
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  public render() {
    const { children } = this.props;
    if (this.state.hasError) {
      return (
        <div className="global-error-boundary">
          <div className="error-content">
            <div className="error-icon">⚠️</div>
            <h1>Neural Link Severed</h1>
            <p>A critical React rendering crash has occurred in the UI tree.</p>
            <div className="error-details">
              <strong>Error:</strong> <code>{this.state.error?.message}</code>
              <br/><br/>
              <strong>Stack Trace:</strong>
              <pre>{this.state.errorInfo?.componentStack}</pre>
            </div>
            <button 
              className="retry-button"
              onClick={() => window.location.reload()}
            >
              Re-initialize System
            </button>
          </div>
          <style>{`
            .global-error-boundary {
              height: 100vh;
              width: 100vw;
              display: flex;
              align-items: center;
              justify-content: center;
              background: #09090b;
              color: #fff;
              font-family: 'Inter', sans-serif;
            }
            .error-content {
              text-align: center;
              max-width: 500px;
              padding: 40px;
              background: rgba(255, 95, 31, 0.05);
              border: 1px solid rgba(255, 95, 31, 0.2);
              border-radius: 24px;
              backdrop-filter: blur(20px);
            }
            .error-icon {
              font-size: 48px;
              margin-bottom: 20px;
            }
            h1 {
              font-size: 24px;
              margin-bottom: 16px;
              color: #FF5F1F;
              text-transform: uppercase;
              letter-spacing: 0.1em;
            }
            p {
              color: rgba(255, 255, 255, 0.7);
              margin-bottom: 24px;
              line-height: 1.6;
            }
            .error-details {
              background: rgba(0, 0, 0, 0.3);
              padding: 12px;
              border-radius: 8px;
              margin-bottom: 24px;
              font-family: monospace;
              font-size: 12px;
              color: #ff6b6b;
              text-align: left;
              overflow-x: auto;
            }
            .retry-button {
              background: #FF5F1F;
              color: #000;
              border: none;
              padding: 12px 24px;
              border-radius: 12px;
              font-weight: 600;
              cursor: pointer;
              transition: all 0.2s;
            }
            .retry-button:hover {
              transform: scale(1.05);
              box-shadow: 0 0 20px rgba(255, 95, 31, 0.4);
            }
          `}</style>
        </div>
      );
    }

    return children;
  }
}

export default ErrorBoundary;
