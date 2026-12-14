import { describe, expect, it } from "vitest";
import mod from "./gauss-jacobi-quadrature";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function last(input: unknown = mod.defaultInput): VisualFrame {
    const list = frames(input);
    return list[list.length - 1] as VisualFrame;
}

/** Independent oracle: composite Simpson integration of f times the weight. */
function integrate(f: (x: number) => number, intervals = 20000): number {
    const a = -1;
    const b = 1;
    const h = (b - a) / intervals;
    let sum = f(a) + f(b);
    for (let i = 1; i < intervals; i += 1) sum += (i % 2 === 0 ? 2 : 4) * f(a + i * h);
    return (h / 3) * sum;
}

describe("Gauss-Jacobi Quadrature", () => {
    it("returns sorted interior nodes with positive weights", () => {
        const final = last();
        const nodes = final.meta["nodes"] as number[];
        const weights = final.meta["weights"] as number[];
        expect(nodes).toHaveLength(5);
        expect(weights).toHaveLength(5);
        nodes.forEach((node, index) => {
            expect(node).toBeGreaterThan(-1);
            expect(node).toBeLessThan(1);
            if (index > 0) expect(node).toBeGreaterThan(nodes[index - 1] as number);
            expect(weights[index] as number).toBeGreaterThan(0);
        });
    });

    it("integrates every polynomial up to degree 2n-1 exactly", () => {
        const { n, alpha, beta } = mod.defaultInput as { n: number; alpha: number; beta: number };
        const final = last();
        const nodes = final.meta["nodes"] as number[];
        const weights = final.meta["weights"] as number[];
        const weight = (x: number): number => Math.pow(1 - x, alpha) * Math.pow(1 + x, beta);
        for (let k = 0; k <= 2 * n - 1; k += 1) {
            const quadrature = nodes.reduce((total, x, i) => total + (weights[i] as number) * Math.pow(x, k), 0);
            const exact = integrate((x) => Math.pow(x, k) * weight(x));
            expect(quadrature).toBeCloseTo(exact, 6);
        }
        const mass = weights.reduce((total, value) => total + value, 0);
        expect(mass).toBeCloseTo(integrate(weight), 6);
    });

    it("reproduces the classic three-point Legendre rule", () => {
        const final = last({ n: 3, alpha: 0, beta: 0 });
        const nodes = final.meta["nodes"] as number[];
        const weights = final.meta["weights"] as number[];
        expect(nodes[0]).toBeCloseTo(-Math.sqrt(3 / 5), 10);
        expect(nodes[1]).toBeCloseTo(0, 10);
        expect(nodes[2]).toBeCloseTo(Math.sqrt(3 / 5), 10);
        expect(weights[0]).toBeCloseTo(5 / 9, 10);
        expect(weights[1]).toBeCloseTo(8 / 9, 10);
        expect(weights[2]).toBeCloseTo(5 / 9, 10);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        const used = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
