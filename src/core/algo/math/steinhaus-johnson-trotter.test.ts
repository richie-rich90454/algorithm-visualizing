import { describe, expect, it } from "vitest";
import mod from "./steinhaus-johnson-trotter";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function collected(list: VisualFrame[]): number[][] {
    return list
        .filter((frame) => frame.codeLineNumber === 0 || frame.codeLineNumber === 4)
        .map((frame) => String(frame.meta.permutation).split(" ").map(Number));
}

function allPermutations(n: number): number[][] {
    if (n === 0) return [[]];
    const result: number[][] = [];
    for (const rest of allPermutations(n - 1)) {
        for (let position = 0; position <= rest.length; position += 1) {
            result.push([...rest.slice(0, position), n - 1, ...rest.slice(position)]);
        }
    }
    return result;
}

function factorial(n: number): number {
    let value = 1;
    for (let i = 2; i <= n; i += 1) value *= i;
    return value;
}

function isAdjacentSwap(a: number[], b: number[]): boolean {
    const diff: number[] = [];
    for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) diff.push(i);
    if (diff.length !== 2) return false;
    const [i, j] = diff as [number, number];
    return Math.abs(i - j) === 1 && a[i] === b[j] && a[j] === b[i];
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

describe("Steinhaus-Johnson-Trotter", () => {
    it("visits every permutation once by adjacent swaps", () => {
        for (const n of [2, 3, 4]) {
            const order = collected(frames({ n }));
            expect(order.length).toBe(factorial(n));
            const keys = new Set(order.map((perm) => perm.join(",")));
            expect(keys.size).toBe(factorial(n));
            for (const perm of order) expect([...perm].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
            for (let i = 1; i < order.length; i += 1) {
                expect(isAdjacentSwap(order[i - 1] as number[], order[i] as number[])).toBe(true);
            }
            const expected = new Set(allPermutations(n).map((perm) => perm.join(",")));
            expect(keys).toEqual(expected);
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
