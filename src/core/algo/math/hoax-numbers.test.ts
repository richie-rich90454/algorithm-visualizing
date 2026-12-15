/**
 * hoax-numbers.test.ts
 * The reported list is checked against an independent trial-division oracle
 * and a known value. Frame shape, determinism, and termination are checked
 * separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hoax-numbers";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function digitSum(value: number): number {
    return String(value)
        .split("")
        .reduce((sum, digit) => sum + Number(digit), 0);
}

function factors(value: number): number[] {
    const out: number[] = [];
    let rest = value;
    for (let p = 2; p <= rest; p += 1) {
        if (rest % p === 0) {
            out.push(p);
            while (rest % p === 0) rest /= p;
        }
    }
    return out;
}

function reference(limit: number): number[] {
    const out: number[] = [];
    for (let n = 2; n <= limit; n += 1) {
        const list = factors(n);
        if (list.length === 1 && list[0] === n) continue;
        const factorSum = list.reduce((sum, factor) => sum + digitSum(factor), 0);
        if (digitSum(n) === factorSum) out.push(n);
    }
    return out;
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

describe("Hoax Numbers", () => {
    for (const limit of [10, 50, 100, 500]) {
        it(`matches the reference list up to ${limit}`, () => {
            const list = frames({ limit });
            expect(list[list.length - 1]?.meta["hoaxes"]).toEqual(reference(limit));
        });
    }

    it("finds the known hoax numbers below 100", () => {
        const list = frames({ limit: 100 });
        expect(list[list.length - 1]?.meta["hoaxes"]).toEqual([22, 58, 84, 85, 94]);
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
