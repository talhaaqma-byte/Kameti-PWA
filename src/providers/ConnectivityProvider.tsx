"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

interface ConnectivityContextValue {
  online: boolean;
}

const ConnectivityContext = createContext<ConnectivityContextValue>({
  online: true,
});

interface ConnectivityProviderProps {
  children: ReactNode;
}

function readNavigatorOnline(): boolean {
  if (typeof navigator === "undefined") {
    return true;
  }
  return navigator.onLine;
}

export function ConnectivityProvider({
  children,
}: ConnectivityProviderProps): ReactElement {
  const [online, setOnline] = useState(readNavigatorOnline);

  useEffect(() => {
    const onOnline = (): void => {
      setOnline(true);
    };
    const onOffline = (): void => {
      setOnline(false);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const value = useMemo(
    (): ConnectivityContextValue => ({ online }),
    [online],
  );

  return (
    <ConnectivityContext.Provider value={value}>
      {children}
    </ConnectivityContext.Provider>
  );
}

export function useOnline(): boolean {
  return useContext(ConnectivityContext).online;
}
