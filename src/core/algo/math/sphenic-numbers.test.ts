/** Independent sphenic oracle, frame shape, line coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./sphenic-numbers";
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

function factors(n: number): number[] {
    const out: number[] = [];
    let x = n;
    for (let p = 2; p * p <= x; p += 1) {
        while (x % p === 0) {
            out.push(p);
            x = Math.floor(x / p);
        }
    }
    if (x > 1) out.push(x);
    return out;
}

function isSphenic(n: number): boolean {
    const list = factors(n);
    return list.length === 3 && new Set(list).size === 3;
}

describe("Sphenic Numbers", () => {
    for (const n of [1, 10, 120, 300]) {
        it(`matches the oracle for n = ${n}`, () => {
            const frames = [...mod.run({ n })];
            checkFrames(frames, n >= 30);
            const expected: number[] = [];
            for (let k = 1; k <= n; k += 1) if (isSphenic(k)) expected.push(k);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["sphenic"]).toEqual(expected);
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
