import type { ReactElement, ReactNode } from 'react';

/** Real phones need no frame. See PhoneFrame.web.tsx for the browser version. */
export const PhoneFrame = ({ children }: { children: ReactNode }): ReactElement => <>{children}</>;
