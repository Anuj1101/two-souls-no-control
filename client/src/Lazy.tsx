import { lazy, Suspense, type ComponentProps } from "react";
const World = lazy(async () => ({ default: (await import("./Scene")).Scene }));
export function Scene(props: ComponentProps<typeof World>) {
  return (
    <Suspense fallback={<small>Loading arena…</small>}>
      <World {...props} />
    </Suspense>
  );
}
