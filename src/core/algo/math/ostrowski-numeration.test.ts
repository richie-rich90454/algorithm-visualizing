/** Brute-force uniqueness oracle, frame shape, and termination for Ostrowski numeration. */
import { describe, expect, it } from "vitest";
import mod from "./ostrowski-numeration";
import type { VisualFrame } from "@/types";

interface Case {
    n: number;
    partialQuotients: number[];
}

function a(partial: number[], index: number): number {
    return partial[index - 1] ?? partial[partial.length - 1] ?? 1;
}

function denominatorsFor(n: number, partial: number[]): number[] {
    const q = [1];
    let k = 0;
    while (q[k] <= n && k < 40) {
        q.push(a(partial, k + 1) * (q[k] as number) + (k - 1 >= 0 ? (q[k - 1] as number) : 0));
        k += 1;
    }
    return q;
}

/** Enumerate every digit vector allowed by the Ostrowski constraints. */
function validRepresentations(n: number, partial: number[]): number[][] {
    const q = denominatorsFor(n, partial);
    const top = q.length - 2;
    const results: number[][] = [];
    const digits: number[] = new Array(Math.max(top + 1, 0)).fill(0);
    const walk = (k: number): void => {
        if (k > top) {
            const sum = digits.reduce((total, digit, index) => total + digit * (q[index] as number), 0);
            if (sum === n) results.push([...digits]);
            return;
        }
        const max = k === 0 ? Math.max(0, a(partial, 1) - 1) : a(partial, k + 1);
        for (let digit = 0; digit <= max; digit += 1) {
            if (k >= 1 && digit === a(partial, k + 1) && digits[k - 1] !== 0) continue;
            digits[k] = digit;
            walk(k + 1);
        }
        digits[k] = 0;
    };
    if (top >= 0) walk(0);
    else if (n === 0) results.push([]);
    return results;
}

function runCase(testCase: Case): VisualFrame[] {
    return [...mod.run(testCase)];
}

function summary(list: VisualFrame[]): Record<string, unknown> {
    return (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkShape(list: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("Ostrowski numeration", () => {
    const families: number[][] = [
        [2, 2, 2, 2, 2, 2, 2, 2],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [2, 1, 3, 1, 2, 1, 2, 1],
        [3, 2, 1, 1, 4, 1, 2, 2],
    ];

    it("matches the unique brute-force representation", () => {
        for (const partialQuotients of families) {
            for (let n = 0; n <= 30; n += 1) {
                const expected = validRepresentations(n, partialQuotients);
                expect(expected.length).toBe(1);
                const meta = summary(runCase({ n, partialQuotients }));
                const digits = (meta["digits"] as number[]).slice(0, expected[0]?.length ?? 0);
                expect(digits).toEqual(expected[0]);
                expect(meta["reconstructed"]).toBe(n);
            }
        }
    });

    it("reduces to Zeckendorf for the golden ratio", () => {
        for (let n = 1; n <= 40; n += 1) {
            const meta = summary(runCase({ n, partialQuotients: [1, 1, 1, 1, 1, 1, 1, 1] }));
            const digits = meta["digits"] as number[];
            for (let k = 1; k < digits.length; k += 1) {
                expect((digits[k] ?? 0) * (digits[k - 1] ?? 0)).toBe(0);
            }
        }
    });

    it("handles zero", () => {
        const meta = summary(runCase({ n: 0, partialQuotients: [1, 2, 2] }));
        expect(meta["digits"]).toEqual([]);
        expect(meta["reconstructed"]).toBe(0);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(runCase(mod.defaultInput as Case).map((frame) => frame.codeLineNumber));
        const missing: number[] = [];
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            if (!used.has(line)) missing.push(line);
        }
        expect(missing).toEqual([]);
    });

    it("has well-shaped frames and terminates", () => {
        const list = runCase(mod.defaultInput as Case);
        checkShape(list);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(list.length);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(runCase(mod.defaultInput as Case))).toBe(JSON.stringify(runCase(mod.defaultInput as Case)));
    });
});
