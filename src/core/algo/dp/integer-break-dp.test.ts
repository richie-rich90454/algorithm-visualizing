/** integer-break-dp.test.ts - Correctness against exhaustive partition enumeration. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./integer-break-dp";

/** Maximum product over all partitions of n into at least two parts. */
function brute(n: number): number {
    let best = 0;
    const walk = (remaining: number, minPart: number, product: number, parts: number): void => {
        if (remaining === 0) {
            if (parts >= 2) best = Math.max(best, product);
            return;
        }
        for (let p = minPart; p <= remaining; p += 1) {
            walk(remaining - p, p, product * p, parts + 1);
        }
    };
    walk(n, 1, 1, 0);
    return best;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber!).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
    });
    const used = new Set(fs.map((f) => f.codeLineNumber));
    pc.forEach((_, index) => expect(used.has(index)).toBe(true));
}

describe("Integer Break DP", () => {
    it("matches exhaustive partition enumeration", () => {
        for (let n = 2; n <= 18; n += 1) {
            const fs = frames({ length: n });
            expect(fs[fs.length - 1]?.meta["best"]).toBe(brute(n));
        }
    });

    it("agrees with the known closed-form shape for large n", () => {
        expect(brute(10)).toBe(36);
        expect(brute(8)).toBe(18);
        expect(brute(6)).toBe(9);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        shapes(frames(mod.defaultInput));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
    });
});
