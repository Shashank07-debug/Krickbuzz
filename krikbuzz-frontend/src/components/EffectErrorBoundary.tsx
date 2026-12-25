import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Isolates lazy-loaded motion overlays so a chunk or runtime error in an effect
 * never breaks the live scoreboard or ball feed.
 */
export class EffectErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Deliberately swallow so the live match feed remains uninterrupted
  }

  render(): ReactNode {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}
