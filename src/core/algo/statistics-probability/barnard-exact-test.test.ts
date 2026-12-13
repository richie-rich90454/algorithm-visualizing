/**
 * barnard-exact-test.test.ts - Independent tail enumeration, Fisher
 * recomputation, supremum identity, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./barnard-exact-test";
import type { VisualFrame } from "@/types";

interface Input {
    table: [number, number, number, number];
    grid: number;
    alpha: number;
}

function factorial(n: number): number {
    let result = 1;
    for (let i = 2; i <= n; i += 1) result *= i;
    return result;
}

function binomPmf(n: number, k: number, p: number): number {
    if (k < 0 || k > n) return 0;
    return (factorial(n) / (factorial(k) * factorial(n - k))) * p ** k * (1 - p) ** (n - k);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(10);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(5);
        expect(frame.meta["cols"]).toBe(2);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("BarnardExactTest", () => {
    it("reproduces each tail sum and the supremum independently", () => {
        const input = mod.defaultInput as Input;
        const [a, b, c, d] = input.table;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const piGrid = final?.["piGrid"] as number[];
        const tails = final?.["tails"] as number[];
        expect(piGrid.length).toBe(input.grid);
        expect(tails.length).toBe(input.grid);

        const n1 = a + b;
        const n2 = c + d;
        const observed = Math.abs(a / n1 - c / n2);
        piGrid.forEach((pi, g) => {
            let tail = 0;
            for (let x = 0; x <= n1; x += 1) {
                for (let y = 0; y <= n2; y += 1) {
                    const stat = Math.abs(x / n1 - y / n2);
                    if (stat >= observed - 1e-12) tail += binomPmf(n1, x, pi) * binomPmf(n2, y, pi);
                }
            }
            expect(tails[g]).toBeCloseTo(tail, 9);
        });
        expect(Number(final?.["barnard"])).toBeCloseTo(Math.max(...tails), 12);
    });

    it("recomputes the conditional Fisher p-value", () => {
        const input = mod.defaultInput as Input;
        const [a, b, c, d] = input.table;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const fisher = Number(final?.["fisher"]);

        const n1 = a + b;
        const n2 = c + d;
        const total = n1 + n2;
        const successes = a + c;
        const denominator = factorial(total) / (factorial(successes) * factorial(total - successes));
        const prob = (x: number): number =>
            ((factorial(n1) / (factorial(x) * factorial(n1 - x))) *
                (factorial(n2) / (factorial(successes - x) * factorial(n2 - (successes - x))))) /
            denominator;
        const observed = prob(a);
        let expected = 0;
        for (let x = Math.max(0, successes - n2); x <= Math.min(n1, successes); x += 1) {
            if (prob(x) <= observed + 1e-12) expected += prob(x);
        }
        expect(fisher).toBeCloseTo(Math.min(1, expected), 9);
    });

    it("keeps every tail within the probability range", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const tails = frames[frames.length - 1]?.meta["tails"] as number[];
        for (const tail of tails) {
            expect(tail).toBeGreaterThanOrEqual(0);
            expect(tail).toBeLessThanOrEqual(1 + 1e-9);
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
