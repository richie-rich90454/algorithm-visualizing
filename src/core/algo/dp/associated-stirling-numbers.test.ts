/**
 * associated-stirling-numbers.test.ts - Brute-force set-partition oracle,
 * frame shape, pseudocode coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./associated-stirling-numbers";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Count partitions of an n-set by block count, keeping only blocks of size >= r. */
function bruteForce(n: number, r: number): number[] {
    const counts = new Array<number>(n + 1).fill(0);
    const blockSizes: number[] = [];
    const assign = (item: number): void => {
        if (item === n) {
            if (blockSizes.every((size) => size >= r)) counts[blockSizes.length] += 1;
            return;
        }
        for (let b = 0; b < blockSizes.length; b += 1) {
            blockSizes[b] = (blockSizes[b] ?? 0) + 1;
            assign(item + 1);
            blockSizes[b] = (blockSizes[b] ?? 0) - 1;
        }
        blockSizes.push(1);
        assign(item + 1);
        blockSizes.pop();
    };
    assign(0);
    return counts;
}

describe("Associated Stirling Numbers", () => {
    it("matches brute-force partition enumeration", () => {
        for (let n = 0; n <= 7; n += 1) {
            for (const r of [1, 2, 3]) {
                const frames = collect({ n, r });
                const table = frames.at(-1)?.meta["table"] as number[][];
                expect(table[n]).toEqual(bruteForce(n, r));
            }
        }
    });

    it("keeps infeasible cells at zero", () => {
        const table = collect({ n: 8, r: 3 }).at(-1)?.meta["table"] as number[][];
        for (let i = 0; i <= 8; i += 1) {
            for (let k = 0; k <= 8; k += 1) {
                if (i < k * 3) expect(table[i]?.[k]).toBe(0);
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
