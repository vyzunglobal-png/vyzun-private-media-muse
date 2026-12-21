import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { reportLovableError } from "@/lib/lovable-error-reporting";

type Props = { label: string; children: ReactNode; className?: string };

/** Keeps one broken section (map, feed, checkout) from taking the whole screen down, and offers a retry. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: unknown) { reportLovableError(error, { boundary: `vyzun_${this.props.label.toLowerCase().replace(/\W+/g, "_")}` }); }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className={this.props.className ?? "glass-card grid gap-3 p-5 text-center"}>
        <p className="text-sm font-semibold">{this.props.label} couldn't load.</p>
        <p className="text-xs text-muted-foreground">The rest of the app keeps working.</p>
        <Button variant="outline" onClick={() => this.setState({ failed: false })}>Try again</Button>
      </div>
    );
  }
}
