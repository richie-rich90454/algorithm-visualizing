import { describe, expect, it } from "vitest";
import { CATEGORY_INDEX } from "./catalog";
import { MANIFEST } from "./manifest";
import { ensureCatalog, getAllAlgorithms, getAlgorithm, isCatalogLoaded } from "./index";

describe("sharded catalog", () => {
    it("covers every algorithm exactly once", async () => {
        // Thirty category shards, each counting itself.
        expect(CATEGORY_INDEX).toHaveLength(30);
        expect(CATEGORY_INDEX.reduce((total, shard) => total + shard.count, 0)).toBe(
            MANIFEST.length,
        );

        await ensureCatalog();
        expect(isCatalogLoaded()).toBe(true);

        // A duplicate id would silently collapse in the registry, so the set
        // size is the real check that nothing was dropped.
        const ids = new Set(getAllAlgorithms().map((meta) => meta.id));
        expect(ids.size).toBe(MANIFEST.length);

        for (const meta of MANIFEST) {
            expect(getAlgorithm(meta.id)?.name).toBe(meta.name);
        }
        expect(getAlgorithm("definitely-not-an-algorithm")).toBeNull();
    });
});
