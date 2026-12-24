import React, {
  Component,
  lazy,
  Suspense,
  type ComponentProps,
  type ReactNode,
} from "react";
const World = lazy(async () => ({ default: (await import("./Scene")).Scene }));
class WorldBoundary extends Component<
  { children: ReactNode; play: boolean },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(previous: { play: boolean }) {
    if (previous.play !== this.props.play && this.state.failed)
      this.setState({ failed: false });
  }
  render() {
    if (this.state.failed)
      return (
        <div className="graphics-fallback" role="alert">
          <b>3D graphics unavailable</b>
          <p>
            Your browser could not start WebGL. Try a WebGL2-capable browser
            with hardware acceleration enabled.
            {this.props.play
              ? " Leave the match and retry once graphics are available."
              : " You can still explore the menu and account settings."}
          </p>
        </div>
      );
    return this.props.children;
  }
}
export function Scene(props: ComponentProps<typeof World>) {
  return (
    <WorldBoundary play={props.play}>
      <Suspense fallback={<small>Loading arena…</small>}>
        <World {...props} />
      </Suspense>
    </WorldBoundary>
  );
}
