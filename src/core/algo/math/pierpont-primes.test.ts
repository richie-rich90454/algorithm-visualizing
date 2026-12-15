/** Independent enumeration check, frame shape, determinism, and termination for Pierpont primes. */
import { describe, expect, it } from "vitest";
import mod from "./pierpont-primes";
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

function referencePierpont(maxU: number, maxV: number): number[] {
    const found = new Set<number>();
    for (let u = 0; u <= maxU; u += 1) {
        for (let v = 0; v <= maxV; v += 1) {
            const n = 2 ** u * 3 ** v + 1;
            if (referencePrime(n)) found.add(n);
        }
    }
    return [...found].sort((a, b) => a - b);
}

describe("Pierpont Primes", () => {
    for (const [maxU, maxV] of [
        [4, 3],
        [2, 2],
        [0, 0],
        [6, 0],
    ]) {
        it(`enumerates the rectangle u <= ${maxU}, v <= ${maxV}`, () => {
            const frames = [...mod.run({ maxU, maxV })];
            checkFrames(frames, maxU === 4 && maxV === 3);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["primes"]).toEqual(referencePierpont(maxU as number, maxV as number));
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
