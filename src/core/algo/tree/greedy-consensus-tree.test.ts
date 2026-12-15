/**
 * greedy-consensus-tree.test.ts - Independent bitmask oracle, frame shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./greedy-consensus-tree";

interface Input {
    leaves: string[];
    trees: string[][][];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: greedy on bitmasks instead of comma-separated keys. */
function oracle(input: Input): string[] {
    const leaves = [...new Set([...(input.leaves ?? []), ...input.trees.flat(2)])].sort();
    const index = new Map(leaves.map((leaf, i) => [leaf, i]));
    const maskOf = (clade: string[]): number => {
        let mask = 0;
        for (const leaf of new Set(clade)) {
            const bit = index.get(leaf);
            if (bit !== undefined) mask |= 1 << bit;
        }
        return mask;
    };
    const popcount = (mask: number): number => {
        let count = 0;
        for (let m = mask; m > 0; m &= m - 1) count += 1;
        return count;
    };
    const counts = new Map<number, number>();
    for (const tree of input.trees) {
        const seen = new Set<number>();
        for (const clade of tree) {
            const mask = maskOf(clade);
            const size = popcount(mask);
            if (size >= 2 && size <= leaves.length - 1 && !seen.has(mask)) {
                seen.add(mask);
                counts.set(mask, (counts.get(mask) ?? 0) + 1);
            }
        }
    }
    const full = maskOf(leaves);
    const keys = (mask: number): string =>
        leaves.filter((_, i) => (mask >> i) & 1).join(",");
    const order = [...counts.keys()].sort(
        (a, b) =>
            (counts.get(b) ?? 0) - (counts.get(a) ?? 0) ||
            popcount(b) - popcount(a) ||
            keys(a).localeCompare(keys(b)),
    );
    const accepted: number[] = [full];
    for (const mask of order) {
        const ok = accepted.every((other) => {
            const overlap = mask & other;
            return overlap === 0 || overlap === mask || overlap === other;
        });
        if (ok) accepted.push(mask);
    }
    return accepted.filter((mask) => mask !== full).map(keys).sort();
}

describe("GreedyConsensusTree", () => {
    it("matches the independent bitmask oracle", () => {
        const input = mod.defaultInput as Input;
        const last = collect(input).at(-1);
        const accepted = (last?.meta["accepted"] as string[]).slice().sort();
        expect(accepted).toEqual(oracle(input));
        expect(accepted).toEqual(["A,B", "A,B,C", "D,E"]);
    });

    it("accepts every clade when all trees agree", () => {
        const input: Input = {
            leaves: ["A", "B", "C", "D"],
            trees: [
                [["A", "B"], ["A", "B", "C"]],
                [["A", "B"], ["A", "B", "C"]],
            ],
        };
        const last = collect(input).at(-1);
        expect((last?.meta["accepted"] as string[]).slice().sort()).toEqual(oracle(input));
    });

    it("keeps accepted clades pairwise compatible", () => {
        const input = mod.defaultInput as Input;
        const accepted = collect(input).at(-1)?.meta["accepted"] as string[];
        for (let i = 0; i < accepted.length; i += 1) {
            for (let j = i + 1; j < accepted.length; j += 1) {
                const a = new Set((accepted[i] as string).split(","));
                const b = (accepted[j] as string).split(",");
                const overlap = b.filter((leaf) => a.has(leaf));
                const nested =
                    overlap.length === a.size ||
                    overlap.length === new Set(b).size;
                expect(overlap.length === 0 || nested).toBe(true);
            }
        }
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(200);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
