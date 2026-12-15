/** Independent emirp oracle, frame shape, line coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./emirp";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function isPrime(n: number): boolean {
    if (n < 2) return false;
    for (let d = 2; d * d <= n; d += 1) if (n % d === 0) return false;
    return true;
}

function reverse(n: number): number {
    return Number(String(n).split("").reverse().join(""));
}

function oracle(limit: number): number[] {
    const out: number[] = [];
    for (let p = 2; p <= limit; p += 1) {
        if (!isPrime(p)) continue;
        const reversed = reverse(p);
        if (reversed !== p && isPrime(reversed)) out.push(p);
    }
    return out;
}

describe("Emirps", () => {
    for (const n of [1, 10, 100, 200, 1000]) {
        it(`matches the oracle for n = ${n}`, () => {
            const frames = [...mod.run({ n })];
            checkFrames(frames, n >= 13);
            const expected = oracle(n);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["emirps"]).toEqual(expected);
            expect(final?.["count"]).toBe(expected.length);
        });
    }

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
