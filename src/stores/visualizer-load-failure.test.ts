/**
 * visualizer-load-failure.test.ts - Regression: a failed chunk fetch must not
 * leave a new algorithm id paired with the previous algorithm's frames, and
 * must not destroy the previously loaded run either.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const loadMock = vi.fn();
vi.mock("@/core", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/core")>();
    return { ...actual, loadAlgorithmModule: (id: string) => loadMock(id) };
});
vi.mock("@/core/manifest", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/core/manifest")>();
    return { ...actual };
});

import { useVisualizerStore } from "./visualizer";

beforeEach(() => {
    setActivePinia(createPinia());
    loadMock.mockReset();
});

describe("visualizer store load failures", () => {
    it("reverts the id and keeps the previous run when a chunk fails to load", async () => {
        const store = useVisualizerStore();
        // First load succeeds via the real loader path for this id.
        const core = await import("@/core");
        // The catalog is sharded now, so a test that reads it must load it.
        await core.ensureCatalog();
        const real = core.getAllAlgorithms();
        expect(real.length).toBeGreaterThan(0);
        // Use the real loader directly to obtain a valid module for the mock.
        const { LOADERS } = await import("@/core/manifest");
        const bubble = LOADERS["bubble-sort"];
        loadMock.mockResolvedValueOnce((await bubble!()).default);
        await store.loadAlgorithm("bubble-sort");
        expect(store.algorithmId).toBe("bubble-sort");
        expect(store.totalSteps).toBeGreaterThan(0);

        // A subsequent load rejects: the store must revert and keep the old run.
        loadMock.mockRejectedValueOnce(new Error("chunk offline"));
        await store.loadAlgorithm("insertion-sort");
        expect(store.algorithmId).toBe("bubble-sort");
        expect(store.loadedModule?.id).toBe("bubble-sort");
        expect(store.totalSteps).toBeGreaterThan(0);
        expect(store.currentFrame).not.toBeNull();
        expect(store.isLoading).toBe(false);
    });

    it("reverts the id when the algorithm throws while running", async () => {
        const store = useVisualizerStore();
        const core = await import("@/core");
        await core.ensureCatalog();
        const { LOADERS } = await import("@/core/manifest");
        loadMock.mockResolvedValueOnce((await LOADERS["bubble-sort"]!()).default);
        await store.loadAlgorithm("bubble-sort");
        const steps = store.totalSteps;

        // A module whose generator throws must leave the old run intact.
        const throwing = {
            ...(await LOADERS["insertion-sort"]!()).default,
            run: function* () {
                yield* [];
                throw new Error("bad input");
            },
        };
        loadMock.mockResolvedValueOnce(throwing);
        await store.loadAlgorithm("insertion-sort");
        expect(store.algorithmId).toBe("bubble-sort");
        expect(store.loadedModule?.id).toBe("bubble-sort");
        expect(store.totalSteps).toBe(steps);
        expect(store.isLoading).toBe(false);
    });
});
