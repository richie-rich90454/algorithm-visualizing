/** number-of-ways-to-stay-in-same-place.test.ts - Correctness against exhaustive walk enumeration. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./number-of-ways-to-stay-in-same-place";

/** Enumerate every stay/left/right walk and count those ending at index 0. */
function brute(steps: number, arrLen: number): number {
    let count = 0;
    const walk = (t: number, pos: number): void => {
        if (t === steps) {
            if (pos === 0) count += 1;
            return;
        }
        walk(t + 1, pos);
        if (pos > 0) walk(t + 1, pos - 1);
        if (pos + 1 < arrLen) walk(t + 1, pos + 1);
    };
    walk(0, 0);
    return count;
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

describe("Ways to Stay in the Same Place DP", () => {
    it("matches exhaustive enumeration for small inputs", () => {
        for (let steps = 0; steps <= 8; steps += 1) {
            for (let arrLen = 1; arrLen <= 5; arrLen += 1) {
                const fs = frames({ steps, arrLen });
                expect(fs[fs.length - 1]?.meta["ways"]).toBe(brute(steps, arrLen));
            }
        }
    });

    it("matches the known examples", () => {
        expect(brute(4, 3)).toBe(9);
        expect(brute(4, 2)).toBe(8);
        expect(brute(2, 4)).toBe(2);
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
