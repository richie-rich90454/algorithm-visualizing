/**
 * von-mangoldt-function.test.ts
 * Every value is checked against an independent trial-division computation of
 * the von Mangoldt function, and the partial sum is checked to match. Frame
 * shape, determinism, and termination are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./von-mangoldt-function";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(limit: number): { values: number[]; sum: number } {
    const values: number[] = [];
    let sum = 0;
    for (let n = 2; n <= limit; n += 1) {
        let rest = n;
        let base = 0;
        for (let p = 2; p <= rest; p += 1) {
            if (rest % p === 0) {
                base = p;
                while (rest % p === 0) rest /= p;
                break;
            }
        }
        const lambda = rest === 1 ? Math.log(base) : 0;
        values.push(lambda);
        sum += lambda;
    }
    return { values, sum };
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Von Mangoldt Function", () => {
    for (const limit of [2, 10, 30, 100, 200]) {
        it(`matches the reference values up to ${limit}`, () => {
            const list = frames({ limit });
            const final = list[list.length - 1]?.meta;
            const expected = reference(limit);
            expect(final?.["values"]).toEqual(expected.values);
            expect(final?.["running"] as number).toBeCloseTo(expected.sum, 12);
        });
    }

    it("is nonzero only at prime powers", () => {
        const list = frames({ limit: 50 });
        const values = list[list.length - 1]?.meta["values"] as number[];
        values.forEach((value, index) => {
            const n = index + 2;
            const primePower = (() => {
                for (let p = 2; p <= n; p += 1) {
                    if (n % p === 0) {
                        let rest = n;
                        while (rest % p === 0) rest /= p;
                        return rest === 1 ? p : 0;
                    }
                }
                return 0;
            })();
            expect(value > 0).toBe(primePower > 0);
            if (primePower > 0) expect(value).toBeCloseTo(Math.log(primePower), 12);
        });
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        for (const odd of [null, undefined, {}, { limit: "x" }, { limit: -5 }, { limit: 1e9 }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
