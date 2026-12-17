/**
 * limited-discrepancy-search.test.ts – Completeness and ordering properties.
 *
 * Checks that every leaf is examined exactly once in nondecreasing
 * discrepancy order when the target is absent, that every present target is
 * found, and that frames are well formed and deterministic.
 */

import { describe, expect, it } from "vitest";
import mod from "./limited-discrepancy-search";

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("Limited Discrepancy Search", () => {
    it("examines every leaf exactly once in nondecreasing discrepancy order", () => {
        const frames = collect({ target: 99, depth: 3 });
        const leaves = frames
            .filter((f) => f.meta.leaf !== undefined)
            .map((f) => ({ leaf: Number(f.meta.leaf), discrepancy: Number(f.meta.discrepancy) }));
        expect(leaves).toHaveLength(8);
        expect(new Set(leaves.map((l) => l.leaf)).size).toBe(8);
        for (let i = 1; i < leaves.length; i += 1) {
            expect(leaves[i]!.discrepancy).toBeGreaterThanOrEqual(leaves[i - 1]!.discrepancy);
        }
    });

    it("finds every target that exists in the tree", () => {
        for (let target = 1; target <= 8; target += 1) {
            const frames = collect({ target, depth: 3 });
            expect(frames.some((f) => f.description.startsWith(`Leaf ${target} matches`))).toBe(
                true,
            );
        }
    });

    it("emits well-shaped frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.entities).toHaveLength(15);
            expect(frame.edges).toHaveLength(14);
            expect(frame.description.length).toBeGreaterThan(0);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput).map((f) => f.description);
        const second = collect(mod.defaultInput).map((f) => f.description);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(1000);
    });
});
