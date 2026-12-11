/** Independent primorial + least-prime oracle, known prefix, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./fortunate-numbers";
import type { VisualFrame } from "@/types";

const KNOWN = [3, 5, 7, 13, 23, 17, 19, 23, 37, 61];

/** Independent primality check using the 6k ± 1 form. */
function isPrime(value: number): boolean {
    if (value < 2) return false;
    if (value % 2 === 0 || value % 3 === 0) return value <= 3;
    for (let k = 5; k * k <= value; k += 6) {
        if (value % k === 0 || value % (k + 2) === 0) return false;
    }
    return true;
}

function leastPrimeAbove(limit: number): number {
    let value = limit + 1;
    while (!isPrime(value)) value += 1;
    return value;
}

/** Oracle: build primorials from scratch and scan upward for the least prime. */
function oracle(count: number): number[] {
    const result: number[] = [];
    let primorial = 1;
    let prime = 2;
    for (let round = 0; round < count; round += 1) {
        primorial *= prime;
        result.push(leastPrimeAbove(primorial + 1) - primorial);
        do {
            prime += 1;
        } while (!isPrime(prime));
    }
    return result;
}

function fortunes(input: unknown): number[] {
    const frames = [...mod.run(input)];
    const raw = frames[frames.length - 1]?.meta["fortunes"];
    return Array.isArray(raw) ? raw.map((value) => Number(value)) : [];
}

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => expect(entity.type).toBe("bar"));
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    }
}

describe("Fortunate Numbers", () => {
    it("reproduces the known prefix", () => {
        expect(fortunes({ count: 10 })).toEqual(KNOWN);
    });

    for (const count of [1, 2, 5, 8, 10]) {
        it(`matches the primorial oracle for ${count} values`, () => {
            expect(fortunes({ count })).toEqual(oracle(count));
        });
    }

    it("each value is a genuine gap to the least prime", () => {
        const values = fortunes({ count: 6 });
        let primorial = 1;
        let prime = 2;
        for (const value of values) {
            primorial *= prime;
            expect(isPrime(primorial + value)).toBe(true);
            for (let between = primorial + 2; between < primorial + value; between += 1) {
                expect(isPrime(between)).toBe(false);
            }
            do {
                prime += 1;
            } while (!isPrime(prime));
        }
    });

    it("clamps the requested count", () => {
        expect(fortunes({ count: 0 }).length).toBe(1);
        expect(fortunes({}).length).toBe(8);
        expect(fortunes({ count: 100 }).length).toBe(10);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
