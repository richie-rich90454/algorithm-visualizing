/** Independent all-pairs brute force oracle, definition checks, frame shape, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./vampire-numbers";
import type { VisualFrame } from "@/types";

function sorted(text: string): string {
    return text.split("").sort().join("");
}

/** Oracle: try every a · b = n with a ≤ b and apply the definition literally. */
function oracle(n: number): Array<[number, number]> {
    const digits = String(n);
    if (digits.length % 2 !== 0) return [];
    const half = digits.length / 2;
    const signature = sorted(digits);
    const result: Array<[number, number]> = [];
    for (let a = 1; a * a <= n; a += 1) {
        if (n % a !== 0) continue;
        const b = n / a;
        if (String(a).length !== half || String(b).length !== half) continue;
        if (a % 10 === 0 && b % 10 === 0) continue;
        if (sorted(String(a) + String(b)) === signature) result.push([a, b]);
    }
    return result;
}

function fangs(n: number): Array<[number, number]> {
    const frames = [...mod.run({ n })];
    const raw = frames[frames.length - 1]?.meta["fangs"];
    return Array.isArray(raw) ? (raw as Array<[number, number]>) : [];
}

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    }
}

describe("Vampire Numbers", () => {
    for (const n of [1260, 1395, 1435, 1530, 1827, 2187, 6880]) {
        it(`finds the fangs of ${n}`, () => {
            const result = fangs(n);
            expect(result).toEqual(oracle(n));
            expect(result.length).toBeGreaterThan(0);
        });
    }

    for (const n of [100, 1234, 12600, 9999]) {
        it(`matches the oracle for ${n}`, () => {
            expect(fangs(n)).toEqual(oracle(n));
        });
    }

    it("every reported pair multiplies back and shares the digits", () => {
        for (const n of [1260, 1395, 1530, 6880]) {
            for (const [a, b] of fangs(n)) {
                expect(a * b).toBe(n);
                expect(sorted(String(a) + String(b))).toBe(sorted(String(n)));
                expect(a % 10 === 0 && b % 10 === 0).toBe(false);
            }
        }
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
