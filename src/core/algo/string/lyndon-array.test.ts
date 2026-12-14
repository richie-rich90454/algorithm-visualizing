/**
 * lyndon-array.test.ts - Brute-force Lyndon-prefix oracle, suffix-rank sanity,
 * frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { lyndonArray, suffixRanks } from "./lyndon-array";

/** A word is Lyndon when it is smaller than every proper suffix. */
function isLyndon(word: string): boolean {
    for (let k = 1; k < word.length; k += 1) {
        if (!(word < word.slice(k))) return false;
    }
    return word.length > 0;
}

/** Independent oracle: try every prefix length and keep the longest Lyndon one. */
function brute(text: string): number[] {
    const la: number[] = [];
    for (let i = 0; i < text.length; i += 1) {
        let best = 0;
        for (let length = 1; length <= text.length - i; length += 1) {
            if (isLyndon(text.slice(i, i + length))) best = length;
        }
        la.push(best);
    }
    return la;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Lyndon array", () => {
    const cases = ["banana", "abacaba", "aaaa", "abcabc", "mississippi", "z", "", "ababb", "cbaabc"];
    it("matches the brute-force oracle on many strings", () => {
        for (const text of cases) {
            expect(lyndonArray(text)).toEqual(brute(text));
        }
        expect(lyndonArray("aaaa")).toEqual([1, 1, 1, 1]);
        expect(lyndonArray("abcabc")).toEqual([3, 2, 1, 3, 2, 1]);
    });

    it("assigns distinct suffix ranks consistent with lexicographic order", () => {
        for (const text of cases) {
            const rank = suffixRanks(text);
            expect(new Set(rank).size).toBe(text.length);
            for (let i = 0; i < text.length; i += 1) {
                for (let j = 0; j < text.length; j += 1) {
                    const si = text.slice(i);
                    const sj = text.slice(j);
                    if (si < sj) expect(rank[i]).toBeLessThan(rank[j]!);
                    if (si > sj) expect(rank[i]).toBeGreaterThan(rank[j]!);
                }
            }
        }
    });

    it("reports the array in the final frame", () => {
        for (const text of cases) {
            const last = collect({ text }).at(-1)!;
            expect(last.meta["la"]).toEqual(brute(text));
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "character")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
