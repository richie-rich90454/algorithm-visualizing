/**
 * schroder-numbers.test.ts - Brute-force path enumeration, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./schroder-numbers";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Count Schroder paths from (0,0) to (n,n) that never go below the diagonal. */
function countPaths(n: number): number {
    const memo = new Map<string, number>();
    const walk = (x: number, y: number): number => {
        if (x > n || y > n || y > x) return 0;
        if (x === n && y === n) return 1;
        const key = `${x},${y}`;
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        const result = walk(x + 1, y) + walk(x, y + 1) + walk(x + 1, y + 1);
        memo.set(key, result);
        return result;
    };
    return walk(0, 0);
}

describe("SchroderNumbers", () => {
    it("matches brute-force path counts and the known sequence", () => {
        const known = [1, 2, 6, 22, 90, 394, 1806, 8558, 41586];
        for (let n = 0; n < known.length; n += 1) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(last?.meta.value).toBe(countPaths(n));
            expect(last?.meta.value).toBe(known[n]);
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
