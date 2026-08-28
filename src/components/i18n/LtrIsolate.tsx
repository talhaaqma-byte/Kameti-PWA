import type { ReactElement, ReactNode } from "react";

interface LtrIsolateProps {
  children: ReactNode;
  className?: string;
}

/** Keeps phone numbers, IDs, and PKR amounts visually LTR inside RTL layouts. */
export function LtrIsolate({
  children,
  className,
}: LtrIsolateProps): ReactElement {
  return (
    <bdi dir="ltr" className={className}>
      {children}
    </bdi>
  );
}
