/** Numerical-integration oracle, frame shape, and termination for erf. */
import { describe, expect, it } from "vitest";
import mod from "./error-function";
import type { VisualFrame } from "@/types";

/** Independent oracle: composite Simpson integration of the defining integral. */
function erfOracle(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const y = Math.abs(x);
    const f = (t: number): number => Math.exp(-t * t);
    const n = 20000;
    const h = y / n;
    let sum = f(0) + f(y);
    for (let i = 1; i < n; i += 1) sum += (i % 2 === 0 ? 2 : 4) * f(i * h);
    return (sign * 2 * (h / 3) * sum) / Math.sqrt(Math.PI);
}

function frames(x: number): VisualFrame[] {
    return [...mod.run({ x })];
}

function result(x: number): number {
    const list = frames(x);
    return Number(list[list.length - 1]?.meta["result"]);
}

function checkShape(list: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("Error function", () => {
    it("matches Simpson integration across both branches", () => {
        for (const x of [-3, -1.5, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3, 4]) {
            expect(Math.abs(result(x) - erfOracle(x))).toBeLessThan(1e-9);
        }
    });

    it("matches textbook values", () => {
        expect(Math.abs(result(1) - 0.8427007929497149)).toBeLessThan(1e-12);
        expect(Math.abs(result(2) - 0.9953222650189527)).toBeLessThan(1e-12);
        expect(Math.abs(result(2.5) - 0.999593047982555)).toBeLessThan(1e-12);
        expect(Math.abs(result(3) - 0.9999779095030014)).toBeLessThan(1e-12);
        expect(result(0)).toBe(0);
    });

    it("is odd and monotone", () => {
        for (const x of [0.3, 0.9, 1.7, 2.2, 3.1]) {
            expect(Math.abs(result(-x) + result(x))).toBeLessThan(1e-12);
            expect(result(x)).toBeGreaterThan(result(x - 0.1));
        }
    });

    it("clamps far in the tail", () => {
        expect(result(10)).toBe(1);
        expect(result(-10)).toBe(-1);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames(Number((mod.defaultInput as { x: number }).x)).map((frame) => frame.codeLineNumber));
        const missing: number[] = [];
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            if (!used.has(line)) missing.push(line);
        }
        expect(missing).toEqual([]);
    });

    it("has well-shaped frames and terminates", () => {
        const list = frames(Number((mod.defaultInput as { x: number }).x));
        checkShape(list);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(list.length);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames(Number((mod.defaultInput as { x: number }).x)))).toBe(
            JSON.stringify(frames(Number((mod.defaultInput as { x: number }).x))),
        );
    });
});
