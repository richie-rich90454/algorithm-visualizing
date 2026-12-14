import { describe, expect, it } from "vitest";
import mod from "./jacobi-theta-function";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function thetaOf(list: VisualFrame[]): number {
    const last = list[list.length - 1];
    return Number(last?.meta.theta ?? 0);
}

function directSum(q: number, limit: number): number {
    let sum = 0;
    for (let n = -limit; n <= limit; n += 1) sum += q ** (n * n);
    return sum;
}

/** Jacobi triple product: an independent formula for θ₃. */
function tripleProduct(q: number, count = 200): number {
    let product = 1;
    for (let m = 1; m <= count; m += 1) {
        product *= (1 - q ** (2 * m)) * (1 + q ** (2 * m - 1)) ** 2;
    }
    return product;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Jacobi Theta Function", () => {
    it("equals the direct partial sum", () => {
        for (const [q, n] of [[0.3, 4], [0.5, 6], [0.7, 6]] as Array<[number, number]>) {
            expect(thetaOf(frames({ q, n }))).toBeCloseTo(directSum(q, n), 12);
        }
    });

    it("agrees with the Jacobi triple product within truncation error", () => {
        for (const q of [0.3, 0.5, 0.7]) {
            expect(thetaOf(frames({ q, n: 6 }))).toBeCloseTo(tripleProduct(q), 4);
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames());
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
