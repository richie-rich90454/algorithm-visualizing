/**
 * fubini-numbers.test.ts - Brute-force ordered partitions, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./fubini-numbers";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Count ordered set partitions by choosing the first block, then recursing. */
function orderedPartitions(items: number[]): number {
    if (items.length === 0) return 1;
    const n = items.length;
    let count = 0;
    for (let mask = 1; mask < 1 << n; mask += 1) {
        const rest = items.filter((_, i) => (mask & (1 << i)) === 0);
        count += orderedPartitions(rest);
    }
    return count;
}

describe("FubiniNumbers", () => {
    it("matches brute-force ordered partitions and the known sequence", () => {
        const known = [1, 1, 3, 13, 75, 541];
        for (let n = 0; n < known.length; n += 1) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            const items = Array.from({ length: n }, (_, i) => i);
            expect(last?.meta.total).toBe(orderedPartitions(items));
            expect(last?.meta.total).toBe(known[n]);
        }
    });

    it("keeps every row consistent with its triangle entries", () => {
        const frames = collect({ n: 6 });
        const last = frames[frames.length - 1];
        const row =
            last?.entities
                .filter((e) => e.metadata.row === 6)
                .map((e) => Number(e.value)) ?? [];
        expect(row.reduce((a, b) => a + b, 0)).toBe(last?.meta.total);
        expect(row).toEqual([0, 1, 62, 540, 1560, 1800, 720]);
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
            expect(frame.description.length).toBeGreaterThan(0);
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
