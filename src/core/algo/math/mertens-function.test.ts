/**
 * mertens-function.test.ts
 * Mobius values are checked against brute-force factorization, and the Mertens
 * values against their prefix sums. Frame shape, determinism, and termination
 * are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./mertens-function";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(n: number): VisualFrame["meta"] {
    const all = frames({ n });
    return all[all.length - 1]!.meta;
}

function bruteMobius(k: number): number {
    if (k === 1) return 1;
    let x = k;
    let distinct = 0;
    for (let p = 2; p * p <= x; p += 1) {
        if (x % p === 0) {
            let count = 0;
            while (x % p === 0) {
                x /= p;
                count += 1;
            }
            if (count > 1) return 0;
            distinct += 1;
        }
    }
    if (x > 1) distinct += 1;
    return distinct % 2 === 0 ? 1 : -1;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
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

describe("Mertens Function", () => {
    for (const n of [1, 2, 10, 20, 50]) {
        it(`matches brute force for n = ${n}`, () => {
            const meta = finalMeta(n);
            const expectedMu: number[] = [];
            for (let k = 1; k <= n; k += 1) expectedMu.push(bruteMobius(k));
            expect(meta["mu"]).toEqual(expectedMu);

            const expectedMertens: number[] = [];
            let running = 0;
            for (const value of expectedMu) {
                running += value;
                expectedMertens.push(running);
            }
            expect(meta["mertens"]).toEqual(expectedMertens);
            expect(meta["zeros"]).toBe(expectedMu.filter((value) => value === 0).length);
        });
    }

    it("keeps the prefix relation at every Mertens entry", () => {
        const meta = finalMeta(30);
        const mertens = meta["mertens"] as number[];
        const mu = meta["mu"] as number[];
        for (let i = 0; i < mertens.length; i += 1) {
            const previous = i === 0 ? 0 : (mertens[i - 1] as number);
            expect(mertens[i]).toBe(previous + (mu[i] as number));
        }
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
        for (const odd of [null, undefined, {}, { n: "x" }, { n: -5 }, { n: 1e9 }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
