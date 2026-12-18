/**
 * heavy-light-decomposition.test.ts – Minimum viable test for HLD.
 */

import { describe, expect, it } from "vitest";
import heavyLightDecomposition from "./heavy-light-decomposition";

describe("HeavyLightDecomposition", () => {
    it("yields at least one frame", () => {
        const generator = heavyLightDecomposition.run(heavyLightDecomposition.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = heavyLightDecomposition.run(heavyLightDecomposition.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches an independent path-count oracle", () => {
        const input = heavyLightDecomposition.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
        };
        const ids = input.ids;
        // Every non-root node belongs to exactly one heavy chain: one path starts
        // at the root and one more starts at every light edge. A node with k
        // children has exactly one heavy child, so it contributes k - 1 light edges.
        const childCount = new Map<string, number>(ids.map((id) => [id, 0]));
        for (const [child, parent] of Object.entries(input.parentMap)) {
            if (parent) childCount.set(parent, (childCount.get(parent) ?? 0) + 1);
        }
        const internal = [...childCount.values()].filter((count) => count > 0);
        const expectedPaths = 1 + (ids.length - 1 - internal.length);

        const frames = [...heavyLightDecomposition.run(input)];
        const final = frames[frames.length - 1]!;
        expect(final.meta["paths"]).toBe(expectedPaths);
        // Every heavy edge is highlighted and every light edge stays idle.
        const highlighted = final.edges.filter((edge) => edge.state !== "idle").length;
        expect(highlighted).toBe(internal.length);
    });
});
