import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useDb, useDbAction, useDbWrite } from "../../db/react/hooks.ts";
import { setSetting } from "../../db/settings.ts";
import { usePlatform } from "../../platform/PlatformContext.tsx";
import { buildExport, checkedBackupText } from "./exportJson.ts";
import { exportFileName } from "./format.ts";

/** Browsers can report a download request, but cannot confirm it finished. */
export function useBackup() {
  const ctx = useDb();
  const write = useDbWrite();
  const action = useDbAction();
  const { t } = useTranslation();
  const { files } = usePlatform();
  const [pending, setPending] = useState<{ name: string; at: string } | null>(
    null,
  );

  async function backUp() {
    const file = await buildExport(ctx);
    const name = exportFileName("json", new Date(file.exported_at));
    const result = await files.share({
      name,
      mime: "application/json",
      text: checkedBackupText(file),
    });
    if (result === "cancelled") return;
    if (files.keepsIn === "downloads") {
      setPending({ name, at: file.exported_at });
      return;
    }
    await write((c) => setSetting(c, "last_backup_at", file.exported_at));
  }

  const confirmation = pending && {
    title: t("data.checkBackup.title"),
    body: t("data.checkBackup.body", { name: pending.name }),
    confirmLabel: t("data.checkBackup.saved"),
    cancelLabel: t("data.cancel"),
    onCancel: () => {
      setPending(null);
    },
    onConfirm: () => {
      setPending(null);
      action.run((c) => setSetting(c, "last_backup_at", pending.at));
    },
  };
  return {
    backUp,
    confirmation,
    confirming: action.pending || pending !== null,
  };
}
