import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** Only mount while waiting. Fast local reads should never flash a placeholder. */
export function DelayedSkeleton({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(true);
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, []);

  if (!visible) return null;
  return (
    <div role="status">
      <span className="sr-only">{t("common.loading")}</span>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        {children}
      </div>
    </div>
  );
}
