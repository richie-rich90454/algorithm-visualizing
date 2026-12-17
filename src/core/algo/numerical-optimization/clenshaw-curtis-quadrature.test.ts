/**
 * clenshaw-curtis-quadrature.test.ts - Moment conditions, Simpson cross-check,
 * polynomial exactness, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./clenshaw-curtis-quadrature";
import type { VisualFrame } from "@/types";

interface Input {
    a: number;
    b: number;
    n: number;
    fn: string;
}

const FNS: Record<string, (x: number) => number> = {
    x2: (x) => x * x,
    x3: (x) => x * x * x,
    sin: Math.sin,
    cos: Math.cos,
    exp: Math.exp,
};

/** Composite Simpson with many panels as an independent integral. */
function simpson(f: (x: number) => number, a: number, b: number, panels: number): number {
    const even = panels % 2 === 0 ? panels : panels + 1;
    const h = (b - a) / even;
    let sum = f(a) + f(b);
    for (let i = 1; i < even; i += 1) sum += (i % 2 === 1 ? 4 : 2) * f(a + i * h);
    return (h / 3) * sum;
}

function finalMeta(input: Input) {
    const frames = [...mod.run(input)];
    return { frames, meta: frames[frames.length - 1]!.meta };
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(n + 1);
        expect(frame.meta["cols"]).toBe(5);
        expect(frame.entities.length).toBe((n + 1) * 5);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Clenshaw-Curtis quadrature", () => {
    it("satisfies every moment condition it was built from", () => {
        const { frames, meta } = finalMeta({ a: -1, b: 2, n: 8, fn: "sin" });
        checkFrames(frames, 8);
        const nodes = meta["nodes"] as number[];
        const weights = meta["weights"] as number[];
        for (let p = 0; p <= 8; p += 1) {
            let moment = 0;
            for (let k = 0; k < nodes.length; k += 1)
                moment += (weights[k] as number) * (nodes[k] as number) ** p;
            expect(moment).toBeCloseTo((2 ** (p + 1) - (-1) ** (p + 1)) / (p + 1), 6);
        }
        expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(3, 8);
    });

    it("agrees with dense Simpson integration on smooth functions", () => {
        const cases: Input[] = [
            { a: 0, b: Math.PI, n: 8, fn: "sin" },
            { a: 0, b: 1, n: 10, fn: "cos" },
            { a: -2, b: 1, n: 12, fn: "exp" },
            { a: 0.5, b: 2.5, n: 8, fn: "sin" },
        ];
        for (const input of cases) {
            const { frames, meta } = finalMeta(input);
            checkFrames(frames, input.n);
            const reference = simpson(FNS[input.fn]!, input.a, input.b, 4000);
            expect(Number(meta["running"])).toBeCloseTo(reference, 7);
            expect(Number(meta["error"])).toBeLessThan(1e-6);
        }
    });

    it("integrates low-degree polynomials exactly", () => {
        for (const fn of ["x2", "x3"]) {
            for (const [a, b] of [
                [0, 1],
                [-2, 3],
                [1.5, 4],
            ]) {
                const { meta } = finalMeta({ a: a as number, b: b as number, n: 8, fn });
                expect(Math.abs(Number(meta["running"]) - Number(meta["exact"]))).toBeLessThan(
                    1e-8,
                );
            }
        }
    });

    it("improves the sine estimate as the node count grows", () => {
        const coarse = Number(finalMeta({ a: 0, b: Math.PI, n: 4, fn: "sin" }).meta["error"]);
        const fine = Number(finalMeta({ a: 0, b: Math.PI, n: 12, fn: "sin" }).meta["error"]);
        expect(fine).toBeLessThan(coarse);
        expect(fine).toBeLessThan(1e-10);
    });

    it("is deterministic and references every pseudocode line", () => {
        const input = { a: 0, b: Math.PI, n: 8, fn: "sin" };
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        const referenced = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
