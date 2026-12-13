import { describe, expect, it } from "vitest";
import mod from "./polynomial-composition";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: expand p(q) by summing p[i] * q^i. */
function naiveCompose(p: number[], q: number[]): number[] {
    const degree = (p.length - 1) * (q.length - 1);
    const out = new Array<number>(degree + 1).fill(0);
    let power = [1];
    for (const coefficient of p) {
        for (let k = 0; k < power.length; k += 1) out[k] = (out[k] ?? 0) + coefficient * (power[k] as number);
        const next = new Array<number>(power.length + q.length - 1).fill(0);
        for (let i = 0; i < power.length; i += 1) {
            for (let j = 0; j < q.length; j += 1) next[i + j] = (next[i + j] ?? 0) + (power[i] as number) * (q[j] as number);
        }
        power = next;
    }
    return out;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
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

describe("Polynomial Composition", () => {
    it("matches a direct expansion of p(q)", () => {
        const cases: Array<[number[], number[]]> = [
            [[1, 2, 3], [1, 1]],
            [[5], [2, -1]],
            [[0, 1], [1, 2, 3]],
            [[2, -3, 0, 4], [-1, 2]],
            [[1, 1, 1, 1], [0, 1]],
        ];
        for (const [p, q] of cases) {
            const list = frames({ p, q });
            checkShape(list);
            const result = list[list.length - 1]?.meta["result"] as number[];
            const expected = naiveCompose(p, q);
            expect(result).toHaveLength(expected.length);
            expected.forEach((value, index) => expect(result[index]).toBeCloseTo(value, 9));
        }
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
