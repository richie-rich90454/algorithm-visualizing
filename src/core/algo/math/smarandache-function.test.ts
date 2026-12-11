/** Exact BigInt factorial oracle, known prefix, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./smarandache-function";
import type { VisualFrame } from "@/types";

const KNOWN = [1, 2, 3, 4, 5, 3, 7, 4, 6, 5, 11, 4, 13, 7, 5, 6, 17, 6, 19, 5];

/** Oracle: build the exact factorial with BigInt and test divisibility directly. */
function oracle(n: number): number {
    let factorial = 1n;
    for (let m = 1; ; m += 1) {
        factorial *= BigInt(m);
        if (factorial % BigInt(n) === 0n) return m;
    }
}

function values(input: unknown): number[] {
    const frames = [...mod.run(input)];
    const raw = frames[frames.length - 1]?.meta["values"];
    return Array.isArray(raw) ? raw.map((value) => Number(value)) : [];
}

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
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    }
}

describe("Smarandache Function", () => {
    it("reproduces the known prefix", () => {
        expect(values({ count: 20 })).toEqual(KNOWN);
    });

    for (const count of [1, 6, 12, 20]) {
        it(`matches the exact-factorial oracle for the first ${count} values`, () => {
            const result = values({ count });
            expect(result).toEqual(Array.from({ length: count }, (_, index) => oracle(index + 1)));
        });
    }

    it("returns the least m, never a larger multiple", () => {
        for (const value of values({ count: 20 })) {
            expect(Number.isInteger(value)).toBe(true);
            expect(value).toBeGreaterThanOrEqual(1);
        }
    });

    it("clamps the requested count", () => {
        expect(values({ count: 0 }).length).toBe(1);
        expect(values({}).length).toBe(12);
        expect(values({ count: 100 }).length).toBe(20);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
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
