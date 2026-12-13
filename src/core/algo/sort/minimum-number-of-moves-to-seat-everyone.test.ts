/**
 * minimum-number-of-moves-to-seat-everyone.test.ts - Companion test.
 *
 * The oracle tries every permutation of students against the seats and keeps
 * the cheapest total distance. It shares no logic with sorted pairing.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-number-of-moves-to-seat-everyone";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function oracle(seats: number[], students: number[]): number {
    const n = seats.length;
    if (n === 0) return 0;
    let best = Number.POSITIVE_INFINITY;
    const used = new Array<boolean>(n).fill(false);
    const walk = (index: number, sum: number): void => {
        if (index === n) {
            best = Math.min(best, sum);
            return;
        }
        for (let pick = 0; pick < n; pick += 1) {
            if (used[pick]) continue;
            used[pick] = true;
            walk(index + 1, sum + Math.abs((seats[index] as number) - (students[pick] as number)));
            used[pick] = false;
        }
    };
    walk(0, 0);
    return best;
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("Minimum Number of Moves to Seat Everyone", () => {
    it("matches the exhaustive permutation oracle", () => {
        const random = seeded(90210);
        for (let trial = 0; trial < 80; trial += 1) {
            const n = Math.floor(random() * 8);
            const seats = Array.from({ length: n }, () => Math.floor(random() * 20));
            const students = Array.from({ length: n }, () => Math.floor(random() * 20));
            const frames = collect({ seats, students });
            const last = frames[frames.length - 1];
            expect(last?.meta.moves, JSON.stringify({ seats, students })).toBe(
                oracle(seats, students),
            );
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        for (const [index, frame] of frames.entries()) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(entity.id).toMatch(/^(seat|student)-\d+$/);
                expect(entity.metadata.row === 0 || entity.metadata.row === 1).toBe(true);
                expect(typeof entity.metadata.col).toBe("number");
            }
        }

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty, single, and mismatched inputs", () => {
        const inputs: unknown[] = [
            { seats: [], students: [] },
            { seats: [4], students: [9] },
            { seats: [1, 2, 3], students: [7] },
            { seats: [0, 0, 0], students: [0, 0, 0] },
        ];
        for (const input of inputs) {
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
