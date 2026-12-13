/** Direct-summation oracle, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./faulhaber-sums";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        const missing: number[] = [];
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) if (!lines.has(i)) missing.push(i);
        expect(missing).toEqual([]);
    }
}

function directSum(p: number, n: number): number {
    let total = 0;
    for (let i = 1; i <= n; i += 1) total += i ** p;
    return total;
}

function computed(p: number, n: number): number {
    const frames = [...mod.run({ p, n })];
    return Number(frames[frames.length - 1]?.meta["value"] ?? -1);
}

describe("Faulhaber's Power Sums", () => {
    it("matches the closed forms for p = 1, 2, 3", () => {
        for (const n of [0, 1, 5, 10, 17]) {
            expect(computed(1, n)).toBe((n * (n + 1)) / 2);
            expect(computed(2, n)).toBe((n * (n + 1) * (2 * n + 1)) / 6);
            expect(computed(3, n)).toBe(((n * (n + 1)) / 2) ** 2);
        }
    });

    for (const p of [0, 1, 2, 3, 4, 5, 6]) {
        it(`agrees with direct summation for power ${p}`, () => {
            for (let n = 0; n <= 20; n += 1) {
                expect(computed(p, n), `p=${p} n=${n}`).toBe(directSum(p, n));
            }
        });
    }

    it("clamps out-of-range input", () => {
        expect(computed(-3, -5)).toBe(0);
        expect(computed(99, 3)).toBe(directSum(8, 3));
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("keeps every codeLineNumber inside the pseudocode range for p = 0", () => {
        checkFrames([...mod.run({ p: 0, n: 4 })], false);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
