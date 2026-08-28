"use client";

import { useEffect, useState, type ReactElement } from "react";
import { useTranslations } from "next-intl";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function isBeforeInstallPromptEvent(
  event: Event,
): event is BeforeInstallPromptEvent {
  return (
    "prompt" in event &&
    typeof (event as BeforeInstallPromptEvent).prompt === "function"
  );
}

/** Captures `beforeinstallprompt` and offers install under More. */
export function InstallApp(): ReactElement | null {
  const t = useTranslations("pwa");
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (event: Event): void => {
      if (!isBeforeInstallPromptEvent(event)) {
        return;
      }
      event.preventDefault();
      setDeferred(event);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  if (!deferred || dismissed) {
    return null;
  }

  const onInstall = async (): Promise<void> => {
    setInstalling(true);
    try {
      await deferred.prompt();
      await deferred.userChoice;
      setDeferred(null);
    } catch (error: unknown) {
      console.error("Install prompt failed.", error);
    } finally {
      setInstalling(false);
    }
  };

  return (
    <section
      className="rounded-3xl border border-emerald-200 bg-emerald-50/60 px-5 py-4"
      aria-labelledby="install-app-title"
    >
      <h2
        id="install-app-title"
        className="text-base font-semibold text-emerald-950"
      >
        {t("installTitle")}
      </h2>
      <p className="mt-1 text-sm text-emerald-900/80">{t("installDescription")}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          disabled={installing}
          onClick={() => {
            void onInstall();
          }}
        >
          {t("installButton")}
        </button>
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800"
          onClick={() => {
            setDismissed(true);
          }}
        >
          {t("installDismiss")}
        </button>
      </div>
    </section>
  );
}
