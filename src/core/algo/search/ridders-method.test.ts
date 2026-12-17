/** ridders-method.test.ts - Independent bisection oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./ridders-method";

const f = (x: number): number => x * x * x - 2 * x - 5;

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function finalRoot(frames: Frames): number {
    return frames[frames.length - 1]!.meta.root as number;
}

function bisectionRoot(a: number, b: number): number {
    let lo = a;
    let hi = b;
    for (let iteration = 0; iteration < 200; iteration += 1) {
        const mid = (lo + hi) / 2;
        if (f(lo) * f(mid) <= 0) {
            hi = mid;
        } else {
            lo = mid;
        }
    }
    return (lo + hi) / 2;
}

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(frame.entities).toHaveLength(4);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("bar");
            expect(Number.isFinite(entity.value as number)).toBe(true);
        });
    });
}

describe("RiddersMethod", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        const root = finalRoot(frames);
        expect(root).toBeGreaterThan(2);
        expect(root).toBeLessThan(3);
        expect(Math.abs(f(root))).toBeLessThan(1e-5);
    });

    it("matches an independent bisection oracle", () => {
        const reference = bisectionRoot(2, 3);
        const frames = collect(mod.defaultInput);
        expect(Math.abs(finalRoot(frames) - reference)).toBeLessThan(1e-4);
    });

    it("keeps the root bracketed for several starting intervals", () => {
        for (const input of [
            { a: 2, b: 3, iters: 6 },
            { a: 3, b: 2, iters: 6 },
            { a: 2.5, b: 3, iters: 5 },
        ]) {
            const frames = collect(input);
            const root = finalRoot(frames);
            expect(root).toBeGreaterThanOrEqual(2);
            expect(root).toBeLessThanOrEqual(3);
            expect(Math.abs(f(root))).toBeLessThan(1e-3);
        }
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.estimate)).toEqual(
            second.map((frame) => frame.meta.estimate),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([
            0, 1, 2, 3, 4, 5, 6,
        ]);
    });
});
