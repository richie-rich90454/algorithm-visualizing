/** Exact binomial valuation, frame shape, termination, and determinism for Kummer. */
import { describe, expect, it } from "vitest";
import mod from "./kummer-theorem";
import type { VisualFrame } from "@/types";

/** Exact valuation by factoring the BigInt binomial coefficient. */
function oracle(n: number, k: number, p: number): number {
    const big = BigInt;
    let binom = big(1);
    for (let i = 1; i <= k; i += 1) {
        binom = (binom * big(n - k + i)) / big(i);
    }
    let valuation = 0;
    while (binom % big(p) === big(0)) {
        valuation += 1;
        binom /= big(p);
    }
    return valuation;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[], coverage = true): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Kummer's Theorem", () => {
    const cases: Array<[number, number, number]> = [
        [10, 3, 2],
        [10, 3, 3],
        [120, 7, 5],
        [100, 50, 7],
        [0, 0, 2],
        [5, 0, 3],
    ];

    for (const [n, k, p] of cases) {
        it(`counts carries for C(${n}, ${k}) at p = ${p}`, () => {
            const list = frames({ n, k, p });
            const isDefault =
                n === (mod.defaultInput as { n: number }).n &&
                k === (mod.defaultInput as { k: number }).k &&
                p === (mod.defaultInput as { p: number }).p;
            checkShape(list, isDefault);
            const final = list[list.length - 1]?.meta;
            expect(final?.["valuation"]).toBe(oracle(n, k, p));
            expect(final?.["carries"]).toBe(oracle(n, k, p));
            expect(final?.["digitMatches"]).toBe(true);
        });
    }

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
