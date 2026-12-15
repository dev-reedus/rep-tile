import { Capacitor } from "@capacitor/core";
import { CapacitorSQLite, SQLiteConnection } from "@capacitor-community/sqlite";
import type { RawConnection } from "../driver.ts";
import { capacitorConnection } from "./capacitor.ts";

const DB_NAME = "reptile";

/** Opens the app database on this platform (native plugin, or jeep-sqlite on the web). */
export async function openPlatformConnection(): Promise<RawConnection> {
  const native = Capacitor.isNativePlatform();
  const sqlite = new SQLiteConnection(CapacitorSQLite);

  if (!native) {
    const { defineCustomElements } = await import("jeep-sqlite/loader");
    defineCustomElements(window);
    if (document.querySelector("jeep-sqlite") === null) {
      document.body.appendChild(document.createElement("jeep-sqlite"));
    }
    await customElements.whenDefined("jeep-sqlite");
    await sqlite.initWebStore();
  }

  await sqlite.checkConnectionsConsistency();
  const exists = (await sqlite.isConnection(DB_NAME, false)).result === true;
  const db = exists
    ? await sqlite.retrieveConnection(DB_NAME, false)
    : await sqlite.createConnection(DB_NAME, false, "no-encryption", 1, false);
  await db.open();

  return capacitorConnection(db, {
    ...(native ? {} : { save: () => sqlite.saveToStore(DB_NAME) }),
  });
}
