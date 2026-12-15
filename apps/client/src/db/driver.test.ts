import { describe, expect, test } from "vitest";
import { createDriver, type RawConnection, type SqlDriver } from "./driver.ts";
import { nodeConnection } from "./test/node-connection.ts";

async function freshDriver(): Promise<SqlDriver> {
  const db = createDriver(nodeConnection());
  await db.run("CREATE TABLE t (v TEXT)");
  return db;
}

const values = async (db: SqlDriver) =>
  (await db.all<{ v: string }>("SELECT v FROM t ORDER BY rowid")).map(
    (r) => r.v,
  );

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve = () => {};
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("createDriver", () => {
  test("run and all round-trip with parameters", async () => {
    const db = await freshDriver();
    await db.run("INSERT INTO t (v) VALUES (?)", ["a"]);
    expect(await db.all("SELECT v FROM t WHERE v = ?", ["a"])).toEqual([
      { v: "a" },
    ]);
  });

  test("a transaction commits", async () => {
    const db = await freshDriver();
    const result = await db.transaction(async (tx) => {
      await tx.run("INSERT INTO t (v) VALUES ('a')");
      return 42;
    });
    expect(result).toBe(42);
    expect(await values(db)).toEqual(["a"]);
  });

  test("a throw rolls back and rethrows", async () => {
    const db = await freshDriver();
    await expect(
      db.transaction(async (tx) => {
        await tx.run("INSERT INTO t (v) VALUES ('a')");
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await values(db)).toEqual([]);
  });

  test("a nested transaction joins the outer one", async () => {
    const db = await freshDriver();
    await expect(
      db.transaction(async (tx) => {
        await tx.transaction(async (inner) => {
          await inner.run("INSERT INTO t (v) VALUES ('inner')");
        });
        throw new Error("outer fails");
      }),
    ).rejects.toThrow("outer fails");
    expect(await values(db)).toEqual([]);
  });

  test("a call made during an open transaction waits and stays outside it", async () => {
    const db = await freshDriver();
    const gate = deferred();
    let seenInside: string[] = [];

    const txDone = db
      .transaction(async (tx) => {
        await tx.run("INSERT INTO t (v) VALUES ('a')");
        await gate.promise;
        seenInside = (await tx.all<{ v: string }>("SELECT v FROM t")).map(
          (r) => r.v,
        );
        throw new Error("rollback");
      })
      .catch(() => "rolled back");

    const outside = db.run("INSERT INTO t (v) VALUES ('b')");
    gate.resolve();

    expect(await txDone).toBe("rolled back");
    await outside;
    expect(seenInside).toEqual(["a"]);
    expect(await values(db)).toEqual(["b"]);
  });

  test("a failing ROLLBACK does not hide the original error", async () => {
    const inner = nodeConnection();
    const conn: RawConnection = {
      run: (sql, params) =>
        sql === "ROLLBACK"
          ? Promise.reject(new Error("no transaction is active"))
          : inner.run(sql, params),
      all: (sql, params) => inner.all(sql, params),
    };
    const db = createDriver(conn);
    await expect(
      db.transaction(() => Promise.reject(new Error("the real error"))),
    ).rejects.toThrow("the real error");
  });

  test("a transaction handle cannot be used after the transaction ends", async () => {
    const db = await freshDriver();
    let leaked: SqlDriver | undefined;
    await db.transaction(async (tx) => {
      leaked = tx;
      await tx.run("INSERT INTO t (v) VALUES ('a')");
    });
    await expect(
      leaked?.run("INSERT INTO t (v) VALUES ('late')"),
    ).rejects.toThrow(/finished/);
    await expect(leaked?.all("SELECT v FROM t")).rejects.toThrow(/finished/);
    expect(await values(db)).toEqual(["a"]);
  });
});
