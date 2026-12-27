import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { webEnv } from "@/env";

type GoogleButtonProps = {
  onCredential: (idToken: string) => void;
};

type GoogleAccounts = {
  accounts: {
    id: {
      initialize: (config: {
        client_id: string;
        callback: (response: { credential: string }) => void;
      }) => void;
      renderButton: (
        parent: HTMLElement,
        options: { theme: string; size: string; text: string; locale: string },
      ) => void;
    };
  };
};

function googleApi(): GoogleAccounts | undefined {
  return (window as Window & { google?: GoogleAccounts }).google;
}

let googleInitializedFor: string | null = null;

export function GoogleButton({ onCredential }: GoogleButtonProps) {
  const { t, i18n } = useTranslation();
  const hostRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  const clientId = webEnv.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!clientId || !hostRef.current) {
      return;
    }
    const host = hostRef.current;
    let cancelled = false;

    function render() {
      const google = googleApi();
      if (cancelled || !google || !clientId) {
        return;
      }
      host.replaceChildren();
      if (googleInitializedFor !== clientId) {
        google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            onCredentialRef.current(response.credential);
          },
        });
        googleInitializedFor = clientId;
      }
      google.accounts.id.renderButton(host, {
        theme: "outline",
        size: "large",
        text: "continue_with",
        locale: i18n.language === "ar" ? "ar" : "en",
      });
    }

    const existing = document.querySelector<HTMLScriptElement>(
      "script[data-bringit-google]",
    );
    if (googleApi()) {
      render();
      return () => {
        cancelled = true;
      };
    }
    const script = existing ?? document.createElement("script");
    if (!existing) {
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.dataset.bringitGoogle = "true";
      document.head.append(script);
    }
    script.addEventListener("load", render);
    return () => {
      cancelled = true;
      script.removeEventListener("load", render);
    };
  }, [clientId, i18n.language]);

  if (!clientId) {
    return <p className="text-sm text-muted-foreground">{t("googleUnavailable")}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="sr-only">{t("continueWithGoogle")}</p>
      <div ref={hostRef} />
    </div>
  );
}
