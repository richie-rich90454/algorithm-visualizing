/**
 * helly-property.test.ts - Independent recursive subfamily oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./helly-property";
import type { VisualFrame } from "@/types";

type Family = Record<string, string[]>;

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: recurse over subfamilies, no bitmasks. */
function isHelly(family: Family): boolean {
    const labels = Object.keys(family).sort();
    const sets = labels.map((label) => new Set(family[label]));
    const check = (start: number, chosen: number[]): boolean => {
        if (chosen.length >= 2) {
            let pairwise = true;
            for (let a = 0; a < chosen.length && pairwise; a += 1) {
                for (let b = a + 1; b < chosen.length; b += 1) {
                    const left = sets[chosen[a] as number] as Set<string>;
                    const right = sets[chosen[b] as number] as Set<string>;
                    if (![...left].some((element) => right.has(element))) {
                        pairwise = false;
                        break;
                    }
                }
            }
            if (pairwise) {
                const common = [...(sets[chosen[0] as number] as Set<string>)].filter((element) =>
                    chosen.every((index) => (sets[index] as Set<string>).has(element)),
                );
                if (common.length === 0) return false;
            }
        }
        for (let i = start; i < labels.length; i += 1) {
            chosen.push(i);
            if (!check(i + 1, chosen)) return false;
            chosen.pop();
        }
        return true;
    };
    return check(0, []);
}

describe("HellyProperty", () => {
    it("matches the recursive oracle on several families", () => {
        const families: Family[] = [
            { A: ["x", "y"], B: ["y", "z"], C: ["x", "z"], D: ["x", "y", "z"] },
            { A: ["1", "2", "3"], B: ["2", "3", "4"], C: ["3", "4", "5"], D: ["1", "5"] },
            { A: ["2", "3", "4"], B: ["1", "3", "4"], C: ["1", "2", "4"], D: ["1", "2", "3"] },
            { A: ["p", "q"], B: ["q", "r"], C: ["p", "r"] },
            { A: ["1"], B: ["1", "2"], C: ["1", "2", "3"] },
            { A: ["a", "b"], B: ["b", "c"], C: ["a", "c"], D: ["a", "b", "c"], E: ["c"] },
        ];
        for (const family of families) {
            expect(collect({ sets: family }).at(-1)?.meta["helly"]).toBe(isHelly(family));
        }
    });

    it("marks the default family as non-Helly with a witness", () => {
        const last = collect(mod.defaultInput).at(-1) as VisualFrame;
        expect(last.meta["helly"]).toBe(false);
        expect((last.meta["witnesses"] as string[]).length).toBeGreaterThan(0);
    });

    it("emits well-formed graph frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(collect(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
