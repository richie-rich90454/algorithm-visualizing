/**
 * boats-to-save-people.test.ts – Companion test for Boats to Save People.
 *
 * The oracle is an exact bitmask search over every way to pair the heaviest
 * remaining person with someone else (or alone). It explores all pairings, so
 * it is independent of the module's sorted two-pointer greedy.
 */

import { describe, expect, it } from "vitest";
import mod from "./boats-to-save-people";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function bruteForce(people: number[], limit: number): number {
    const n = people.length;
    if (n === 0) return 0;
    const memo = new Map<number, number>();
    const solve = (mask: number): number => {
        if (mask === 0) return 0;
        const cached = memo.get(mask);
        if (cached !== undefined) return cached;

        let heaviest = -1;
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) === 0) continue;
            if (heaviest === -1 || (people[i] as number) > (people[heaviest] as number))
                heaviest = i;
        }

        let best = 1 + solve(mask & ~(1 << heaviest));
        for (let j = 0; j < n; j += 1) {
            if (j === heaviest || (mask & (1 << j)) === 0) continue;
            if ((people[heaviest] as number) + (people[j] as number) <= limit) {
                best = Math.min(best, 1 + solve(mask & ~(1 << heaviest) & ~(1 << j)));
            }
        }
        memo.set(mask, best);
        return best;
    };
    return solve((1 << n) - 1);
}

const CASES: Array<{ people: number[]; limit: number }> = [
    { people: [3, 2, 2, 1], limit: 3 },
    { people: [], limit: 5 },
    { people: [1], limit: 5 },
    { people: [4, 4, 4, 4], limit: 8 },
    { people: [1, 2, 3, 4, 5], limit: 6 },
    { people: [2, 2, 2, 2, 2], limit: 5 },
    { people: [5, 1, 4, 2], limit: 6 },
    { people: [3, 5, 3, 4], limit: 5 },
];

describe("Boats to Save People", () => {
    it("agrees with the exhaustive pairing oracle", () => {
        for (const testCase of CASES) {
            const frames = collect(testCase);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(testCase)).toBe(
                bruteForce(testCase.people, testCase.limit),
            );
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.edges).toHaveLength(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^person-\d+$/);
                expect(entity.type).toBe("bar");
                expect(typeof entity.value).toBe("number");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty and oversized-weight arrays", () => {
        for (const input of [
            { people: [], limit: 1 },
            { people: [10, 10, 10], limit: 1 },
        ]) {
            const generator = mod.run(input);
            let frames = 0;
            for (const frame of generator) {
                expect(Array.isArray(frame.entities)).toBe(true);
                frames += 1;
                if (frames > 5000) throw new Error("generator did not terminate");
            }
            expect(frames).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
