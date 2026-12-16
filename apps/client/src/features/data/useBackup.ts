import { useCallback } from "react";
import { useDb, useDbWrite } from "../../db/react/hooks.ts";
import { setSetting } from "../../db/settings.ts";
import { usePlatform } from "../../platform/PlatformContext.tsx";
import { buildExport } from "./exportJson.ts";
import { exportFileName } from "./format.ts";

/**
 * "Back up now": hands the full JSON to the share sheet (or downloads it)
 * and records the time, unless the user closed the sheet. Throws if the
 * file can't be made or shared.
 */
export function useBackup(): () => Promise<"shared" | "cancelled"> {
  const ctx = useDb();
  const write = useDbWrite();
  const { files } = usePlatform();
  return useCallback(async () => {
    const file = await buildExport(ctx);
    const result = await files.share({
      name: exportFileName("json", new Date(file.exported_at)),
      mime: "application/json",
      text: JSON.stringify(file),
    });
    if (result === "shared")
      await write((c) => setSetting(c, "last_backup_at", c.now()));
    return result;
  }, [ctx, write, files]);
}
