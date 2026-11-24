import { Component } from "react";
import { Link } from "react-router-dom";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("StreamX UI error:", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="fullscreen-message">
          <p className="eyebrow">STREAMX</p>
          <h1>This scene didn't load.</h1>
          <p>An unexpected interface error occurred. Reloading usually fixes it.</p>
          <div className="button-row">
            <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
              Reload StreamX
            </button>
            <Link to="/" className="button button--glass">
              Go home
            </Link>
          </div>
          {import.meta.env.DEV && (
            <pre className="error-boundary__details">{String(this.state.error?.stack || this.state.error)}</pre>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}
