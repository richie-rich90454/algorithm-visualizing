/** pictorial-structures-dp.test.ts - Correctness against exhaustive configurations. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pictorial-structures-dp";

interface Input {
    unary: number[][];
    spring: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        seen.add(f.codeLineNumber ?? 0);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

/** Enumerate every placement and keep the cheapest joint cost. */
function brute(unary: number[][], spring: number): number {
    let best = Number.POSITIVE_INFINITY;
    const walk = (part: number, previous: number, cost: number): void => {
        if (part === unary.length) {
            best = Math.min(best, cost);
            return;
        }
        const row = unary[part] ?? [];
        for (let p = 0; p < row.length; p += 1) {
            const deform = part === 0 ? 0 : spring * Math.abs(p - previous);
            walk(part + 1, p, cost + (row[p] ?? 0) + deform);
        }
    };
    walk(0, 0, 0);
    return best;
}

describe("Pictorial Structures DP", () => {
    const input = mod.defaultInput as Input;

    it("matches the exhaustive best configuration", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["bestCost"]).toBe(brute(input.unary, input.spring));
    });

    it("returns a path whose cost equals the reported optimum", () => {
        const fs = frames(input);
        const final = fs[fs.length - 1];
        const path = final?.meta["path"] as number[];
        let total = 0;
        for (let i = 0; i < input.unary.length; i += 1) {
            total += (input.unary[i] ?? [])[path[i] ?? 0] ?? 0;
            if (i > 0) total += input.spring * Math.abs((path[i] ?? 0) - (path[i - 1] ?? 0));
        }
        expect(total).toBe(final?.meta["bestCost"]);
    });

    it("terminates cleanly and is deterministic", () => {
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
        expect(JSON.stringify(frames(input))).toBe(JSON.stringify(frames(input)));
    });
});
