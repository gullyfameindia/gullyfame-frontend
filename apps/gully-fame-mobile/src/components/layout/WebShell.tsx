import type { ReactNode } from "react";

/** Android/iOS: children as they are. The web build uses WebShell.web.tsx. */
export default function WebShell({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
