import { mediaStore, useRelease } from "../../sync/media.ts";
import type { Instructions } from "@reptile/exercise-data";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Language } from "../../i18n/language.ts";

// The official Vite plugin fills these empty modules at build time.
export function CommonMistakes({ id, lang }: { id: string; lang: Language }) {
  const { t } = useTranslation();
  const release = useRelease();
  const [tips, setTips] = useState<readonly string[] | null>();
  return (
    <details
      className="rounded-xl border border-border px-3"
      onToggle={(event) => {
        if (!event.currentTarget.open || tips?.length) return;
        setTips(undefined);
        void (
          release
            ? mediaStore
                .guidance(release, lang)
                .then((data) => ({ default: data.mistakes }))
            : lang === "it"
              ? import("./mistakes.it.json")
              : import("./mistakes.en.json")
        ).then(
          ({ default: data }) => {
            setTips((data as Instructions)[id] ?? null);
          },
          () => {
            setTips(null);
          },
        );
      }}
    >
      <summary className="cursor-pointer py-3 font-semibold">
        {t("howTo.mistakes")}
      </summary>
      <div aria-live="polite" aria-busy={tips === undefined} className="pb-3">
        {tips === null ? (
          t("howTo.tipsError")
        ) : tips === undefined ? (
          "…"
        ) : (
          <ul className="list-disc space-y-2 pl-5">
            {tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
