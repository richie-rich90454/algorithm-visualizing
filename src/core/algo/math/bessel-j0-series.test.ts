/** Integral-representation oracle, frame shape, coverage, determinism, and termination for J0. */
import { describe, expect, it } from "vitest";
import mod from "./bessel-j0-series";
import type { VisualFrame } from "@/types";

/** Independent oracle: J0(x) = (1/pi) * integral from 0 to pi of cos(x sin t) dt. */
function referenceJ0(x: number): number {
    const intervals = 20000;
    const h = Math.PI / intervals;
    let weighted = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const weight = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
        weighted += weight * Math.cos(x * Math.sin(i * h));
    }
    return ((h / 3) * weighted) / Math.PI;
}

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

function lastSum(frames: VisualFrame[]): number {
    return Number(frames[frames.length - 1]?.meta["sum"]);
}

describe("Bessel J0 (Power Series)", () => {
    it("matches the integral representation", () => {
        for (const x of [0, 0.5, 1, 2.5, 5, -3]) {
            const frames = [...mod.run({ x, tolerance: 1e-13, maxTerms: 80 })];
            checkFrames(frames);
            expect(lastSum(frames)).toBeCloseTo(referenceJ0(x), 9);
        }
    });

    it("is even and equals one at zero", () => {
        expect(lastSum([...mod.run({ x: 0 })])).toBeCloseTo(1, 15);
        for (const x of [1.3, 4.2]) {
            expect(lastSum([...mod.run({ x })])).toBeCloseTo(lastSum([...mod.run({ x: -x })]), 12);
        }
    });

    it("crosses zero near the first root 2.40483", () => {
        expect(Math.abs(lastSum([...mod.run({ x: 2.4048255577, tolerance: 1e-14, maxTerms: 90 })]))).toBeLessThan(1e-8);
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
        expect(count).toBeGreaterThan(3);
        expect(generator.next().done).toBe(true);
    });
});
