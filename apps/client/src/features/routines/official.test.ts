import { expect, it, vi } from "vitest";
import metadata from "../../../../../packages/exercise-data/src/generated/movekit.json" with { type: "json" };
import { testContext } from "../../db/test/helpers.ts";
import { getRow } from "../../db/repository.ts";

it("installs the official catalog and resolves every starter without community media", async () => {
  const clips = Object.fromEntries(
    Object.keys(metadata).map((slug) => [
      slug,
      {
        provider: "movekit",
        mediaId: slug,
        video: slug + ".mp4",
        still: slug + ".webp",
        videoBytes: 1,
      },
    ]),
  );
  vi.stubGlobal("__MOVEKIT_CLIPS__", clips);
  vi.resetModules();
  try {
    const { CATALOG, CATALOG_BY_SLUG, OFFICIAL } =
      await import("@reptile/exercise-data");
    const { syncCatalog } = await import("../../db/catalogSync.ts");
    const { STARTERS } = await import("./starters.ts");
    const ctx = await testContext();
    expect(OFFICIAL).toBe(true);
    await syncCatalog(ctx);
    expect(CATALOG).toHaveLength(711);
    const { buildExport } = await import("../data/exportJson.ts");
    const { importExport } = await import("../data/importJson.ts");
    const { createFromStarter } = await import("./actions.ts");
    await createFromStarter(ctx, "pushPullLegs", (key) => key);
    const backup = await buildExport(ctx);
    const restored = await testContext();
    const community = await import(
      "../../../../../packages/exercise-data/src/generated/catalog.json",
      { with: { type: "json" } }
    );
    await syncCatalog(restored, community.default, 3);
    const legacy = community.default.find(
      (e) => e.slug === "overhead-triceps-extension",
    );
    if (!legacy) throw Error("missing legacy exercise");
    expect((await importExport(restored, backup, "replace")).ok).toBe(true);
    expect(await getRow(restored, "exercises", legacy.id)).toMatchObject({
      deleted_at: null,
    });
    expect((await buildExport(restored)).data.routine_exercises).toHaveLength(
      backup.data.routine_exercises.length,
    );
    for (const routine of Object.values(STARTERS).flat())
      for (const { slug } of routine.items) {
        const ex = CATALOG_BY_SLUG.get(slug);
        if (!ex) throw Error(slug);
        expect(ex.media?.provider).toBe("movekit");
        expect(await getRow(ctx, "exercises", ex.id)).toMatchObject({
          name: ex.names.en,
        });
      }
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
});
