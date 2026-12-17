import type { ErrorComponentProps } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Gecko } from "./Gecko.tsx";

/** A page couldn't read its data: say so and offer Try again. */
export function LoadError({ reset }: Pick<ErrorComponentProps, "reset">) {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col items-center gap-4 px-6 py-16 text-center">
      <Gecko pose="search" decorative />
      <h2 className="text-xl font-semibold">{t("loadError.title")}</h2>
      <p role="alert" className="max-w-sm text-muted">
        {t("loadError.body")}
      </p>
      <button
        type="button"
        className="min-h-11 rounded-xl bg-accent px-5 font-semibold text-bg"
        onClick={reset}
      >
        {t("common.retry")}
      </button>
    </section>
  );
}
