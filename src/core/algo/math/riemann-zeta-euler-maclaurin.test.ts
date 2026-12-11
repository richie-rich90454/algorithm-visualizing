/** Closed-form zeta oracle, frame shape, coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./riemann-zeta-euler-maclaurin";
import type { VisualFrame } from "@/types";

const APERY = 1.2020569031595942;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
        expect(lines.has(i)).toBe(true);
    }
}

function lastZeta(frames: VisualFrame[]): number {
    return Number(frames[frames.length - 1]?.meta["total"]);
}

describe("Riemann Zeta (Euler-Maclaurin)", () => {
    it("matches the closed forms at even arguments", () => {
        const cases: Array<[number, number]> = [
            [2, (Math.PI ** 2) / 6],
            [4, (Math.PI ** 4) / 90],
            [6, (Math.PI ** 6) / 945],
        ];
        for (const [s, expected] of cases) {
            const frames = [...mod.run({ s, cutoff: 8, order: 4 })];
            checkFrames(frames);
            expect(lastZeta(frames)).toBeCloseTo(expected, 9);
        }
    });

    it("matches Apery's constant at s = 3", () => {
        expect(lastZeta([...mod.run({ s: 3, cutoff: 10, order: 4 })])).toBeCloseTo(APERY, 9);
    });

    it("is stable as the cutoff changes", () => {
        const small = lastZeta([...mod.run({ s: 2.5, cutoff: 5, order: 4 })]);
        const large = lastZeta([...mod.run({ s: 2.5, cutoff: 25, order: 4 })]);
        expect(small).toBeCloseTo(large, 8);
    });

    it("decreases as s grows", () => {
        let previous = Infinity;
        for (const s of [1.5, 2, 3, 5, 10]) {
            const value = lastZeta([...mod.run({ s })]);
            expect(value).toBeGreaterThan(1);
            expect(value).toBeLessThan(previous);
            previous = value;
        }
    });

    it("reports a remainder estimate that bounds the actual error on the default input", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1];
        const estimate = Number(final?.meta["error"]);
        const actual = Math.abs(Number(final?.meta["total"]) - (Math.PI ** 2) / 6);
        expect(estimate).toBeGreaterThan(0);
        expect(actual).toBeLessThan(estimate * 4);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
