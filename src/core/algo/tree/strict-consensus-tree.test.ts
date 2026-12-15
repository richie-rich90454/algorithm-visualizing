/**
 * strict-consensus-tree.test.ts - Independent set-intersection oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./strict-consensus-tree";

interface Input {
    leaves: string[];
    trees: string[][][];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

const keyOf = (clade: string[]): string => [...new Set(clade)].sort().join(",");

/** Independent oracle: intersect normalized clade sets with array filters. */
function oracle(input: Input): Set<string> {
    const leafCount = new Set(input.trees.flat(2)).size;
    const sets = input.trees.map(
        (tree) =>
            new Set(
                tree
                    .map(keyOf)
                    .filter((key) => {
                        const size = key.split(",").length;
                        return size >= 2 && size <= leafCount - 1;
                    }),
            ),
    );
    if (sets.length === 0) return new Set();
    let intersection = [...(sets[0] as Set<string>)];
    for (const set of sets.slice(1)) {
        intersection = intersection.filter((key) => set.has(key));
    }
    return new Set(intersection);
}

describe("StrictConsensusTree", () => {
    it("matches the independent intersection oracle", () => {
        const input = mod.defaultInput as Input;
        const expected = oracle(input);
        const last = collect(input).at(-1);
        expect(last?.meta["shared"]).toBe(expected.size);
        expect(expected).toEqual(new Set(["A,B"]));
    });

    it("reports no shared clades when every tree disagrees", () => {
        const input: Input = {
            leaves: ["A", "B", "C", "D"],
            trees: [
                [["A", "B"]],
                [["A", "C"]],
                [["B", "C"]],
            ],
        };
        const frames = collect(input);
        expect(frames.at(-1)?.meta["shared"]).toBe(oracle(input).size);
        expect(oracle(input).size).toBe(0);
    });

    it("keeps every clade when all trees agree", () => {
        const input: Input = {
            leaves: ["A", "B", "C", "D"],
            trees: [
                [["A", "B"], ["A", "B", "C"]],
                [["A", "B"], ["A", "B", "C"]],
            ],
        };
        expect(collect(input).at(-1)?.meta["shared"]).toBe(2);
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
