/**
 * belady-optimal-cache.test.ts – Tests for Belady's optimal cache.
 */

import { describe, expect, it } from "vitest";
import belady from "./belady-optimal-cache";
import type { VisualFrame } from "@/types";

function collect(input: unknown = belady.defaultInput): VisualFrame[] {
    return [...belady.run(input)];
}

/** Independent dynamic program over every possible cache set. */
function optimalMisses(references: number[], capacity: number): number {
    const key = (set: number[]): string => [...set].sort((a, b) => a - b).join(",");
    let states = new Map<string, number>([["", 0]]);
    for (const page of references) {
        const next = new Map<string, number>();
        const relax = (k: string, cost: number): void => {
            if (!next.has(k) || cost < (next.get(k) as number)) {
                next.set(k, cost);
            }
        };
        for (const [k, cost] of states) {
            const set = k === "" ? [] : k.split(",").map(Number);
            if (set.includes(page)) {
                relax(k, cost);
            } else if (set.length < capacity) {
                relax(key([...set, page]), cost + 1);
            } else {
                for (const victim of set) {
                    relax(key([...set.filter((v) => v !== victim), page]), cost + 1);
                }
            }
        }
        states = next;
    }
    return Math.min(...states.values());
}

function lruMisses(references: number[], capacity: number): number {
    const cache: number[] = [];
    let misses = 0;
    for (const page of references) {
        const at = cache.indexOf(page);
        if (at !== -1) {
            cache.splice(at, 1);
            cache.push(page);
        } else {
            misses += 1;
            if (cache.length >= capacity) {
                cache.shift();
            }
            cache.push(page);
        }
    }
    return misses;
}

describe("Belady optimal cache", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? 0).toBeLessThan(belady.pseudocode?.length ?? 0);
        });
    });

    it("terminates", () => {
        expect(collect().length).toBeLessThan(1000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("matches the brute-force optimal miss count", () => {
        const cases: Array<[number[], number]> = [
            [[1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5], 3],
            [[1, 2, 1, 2, 1, 2], 1],
            [[0, 1, 2, 0, 1, 3, 0, 1, 2, 3], 2],
            [[4, 4, 4, 4], 2],
        ];
        for (const [references, capacity] of cases) {
            const last = collect({ references, capacity }).at(-1);
            expect(last?.meta.misses).toBe(optimalMisses(references, capacity));
        }
    });

    it("never beats the offline optimum and is no worse than LRU", () => {
        const references = (belady.defaultInput as { references: number[] }).references;
        const capacity = (belady.defaultInput as { capacity: number }).capacity;
        const misses = collect().at(-1)?.meta.misses as number;
        expect(misses).toBeLessThanOrEqual(lruMisses(references, capacity));
        expect(misses).toBe(optimalMisses(references, capacity));
    });
});
