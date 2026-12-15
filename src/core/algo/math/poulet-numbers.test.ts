/** Independent Fermat check, frame shape, determinism, and termination for Poulet numbers. */
import { describe, expect, it } from "vitest";
import mod from "./poulet-numbers";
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
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function referencePrime(n: number): boolean {
    if (n < 2) return false;
    for (let d = 2; d * d <= n; d += 1) if (n % d === 0) return false;
    return true;
}

function referencePow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    for (let i = 0; i < exponent; i += 1) result = (result * base) % modulus;
    return result;
}

function referencePoulet(limit: number): number[] {
    const out: number[] = [];
    for (let n = 9; n <= limit; n += 2) {
        if (!referencePrime(n) && referencePow(2, n - 1, n) === 1) out.push(n);
    }
    return out;
}

describe("Poulet Numbers", () => {
    for (const limit of [400, 1000, 10, 350]) {
        it(`matches the reference list up to ${limit}`, () => {
            const frames = [...mod.run({ limit })];
            checkFrames(frames, limit === 400);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["found"]).toEqual(referencePoulet(limit));
        });
    }

    it("records exactly the composites that pass the base-2 test", () => {
        const frames = [...mod.run({ limit: 1000 })];
        const values = frames[frames.length - 1]?.meta["found"] as number[];
        expect(values).toContain(341);
        expect(values).toContain(561);
        expect(values).toContain(645);
    });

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
