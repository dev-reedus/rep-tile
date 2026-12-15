import { describe, expect, it } from "vitest";
import type { Row, SqlValue } from "../driver.ts";
import { capacitorConnection, type PluginDb } from "./capacitor.ts";

type Call = { sql: string; values: SqlValue[]; transaction: boolean };

function fakeDb(rows?: Row[]): PluginDb & { calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    run(sql, values, transaction) {
      calls.push({ sql, values, transaction });
      return Promise.resolve({});
    },
    query() {
      return Promise.resolve(rows === undefined ? {} : { values: rows });
    },
  };
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("capacitorConnection", () => {
  it("passes transaction=false to the plugin", async () => {
    const db = fakeDb();
    const conn = capacitorConnection(db, {});
    await conn.run("INSERT INTO t VALUES (?)", [1]);
    await conn.run("BEGIN", []);
    expect(db.calls.map((c) => c.transaction)).toEqual([false, false]);
    expect(db.calls[0]?.values).toEqual([1]);
  });

  it("all returns query values, empty array when values is undefined", async () => {
    expect(
      await capacitorConnection(fakeDb([{ a: 1 }]), {}).all("SELECT 1", []),
    ).toEqual([{ a: 1 }]);
    expect(await capacitorConnection(fakeDb(), {}).all("SELECT 1", [])).toEqual(
      [],
    );
  });

  it("saves after a statement outside a transaction, before resolving", async () => {
    const d = deferred();
    let saves = 0;
    const conn = capacitorConnection(fakeDb(), {
      save: () => {
        saves++;
        return d.promise;
      },
    });
    let resolved = false;
    const p = conn.run("INSERT INTO t VALUES (1)", []).then(() => {
      resolved = true;
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(saves).toBe(1);
    expect(resolved).toBe(false);
    d.resolve();
    await p;
    expect(resolved).toBe(true);
  });

  it("does not save inside a transaction, saves once on COMMIT", async () => {
    const order: string[] = [];
    const db = fakeDb();
    const origRun = db.run.bind(db);
    db.run = (sql, values, tx) => {
      order.push(sql.trim().split(/\s+/)[0] ?? "");
      return origRun(sql, values, tx);
    };
    const conn = capacitorConnection(db, {
      save: () => {
        order.push("save");
        return Promise.resolve();
      },
    });
    await conn.run("BEGIN", []);
    await conn.run("INSERT INTO t VALUES (1)", []);
    await conn.run("insert into t values (2)", []);
    await conn.run(" commit ", []);
    expect(order).toEqual(["BEGIN", "INSERT", "insert", "commit", "save"]);
  });

  it("does not save on ROLLBACK", async () => {
    let saves = 0;
    const conn = capacitorConnection(fakeDb(), {
      save: () => {
        saves++;
        return Promise.resolve();
      },
    });
    await conn.run("BEGIN", []);
    await conn.run("INSERT INTO t VALUES (1)", []);
    await conn.run("ROLLBACK", []);
    expect(saves).toBe(0);
    await conn.run("INSERT INTO t VALUES (2)", []);
    expect(saves).toBe(1);
  });

  it("native (no save) never saves", async () => {
    const conn = capacitorConnection(fakeDb(), {});
    await expect(
      conn.run("INSERT INTO t VALUES (1)", []),
    ).resolves.toBeUndefined();
  });

  it("a failing save rejects the write", async () => {
    const boom = new Error("quota");
    const conn = capacitorConnection(fakeDb(), {
      save: () => Promise.reject(boom),
    });
    await expect(conn.run("INSERT INTO t VALUES (1)", [])).rejects.toBe(boom);
  });

  it("a failing ROLLBACK still ends the transaction, so later writes save", async () => {
    let saves = 0;
    const db = fakeDb();
    const origRun = db.run.bind(db);
    db.run = (sql, values, tx) =>
      sql === "ROLLBACK"
        ? Promise.reject(new Error("no transaction is active"))
        : origRun(sql, values, tx);
    const conn = capacitorConnection(db, {
      save: () => {
        saves++;
        return Promise.resolve();
      },
    });
    await conn.run("BEGIN", []);
    await expect(conn.run("ROLLBACK", [])).rejects.toThrow();
    await conn.run("INSERT INTO t VALUES (1)", []);
    expect(saves).toBe(1);
  });
});
