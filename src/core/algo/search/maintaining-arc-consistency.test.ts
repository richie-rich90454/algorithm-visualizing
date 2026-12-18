/**
 * maintaining-arc-consistency.test.ts – Brute-force N-Queens check and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maintaining-arc-consistency";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Every N-Queens solution as a column-to-row array, by brute force. */
function referenceSolutions(n: number): number[][] {
    const solutions: number[][] = [];
    const rows: number[] = [];
    const used = new Array<boolean>(n).fill(false);

    const place = (column: number): void => {
        if (column === n) {
            solutions.push([...rows]);
            return;
        }
        for (let row = 0; row < n; row += 1) {
            if (used[row]) {
                continue;
            }
            let safe = true;
            for (let other = 0; other < column; other += 1) {
                if (Math.abs((rows[other] as number) - row) === column - other) {
                    safe = false;
                    break;
                }
            }
            if (!safe) {
                continue;
            }
            used[row] = true;
            rows.push(row);
            place(column + 1);
            rows.pop();
            used[row] = false;
        }
    };

    place(0);
    return solutions;
}

function isValid(solution: number[], n: number): boolean {
    if (solution.length !== n) {
        return false;
    }
    if (new Set(solution).size !== n) {
        return false;
    }
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            if (Math.abs((solution[i] as number) - (solution[j] as number)) === j - i) {
                return false;
            }
        }
    }
    return true;
}

function checkShape(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(typeof frame.description).toBe("string");
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.meta).toBeDefined();
    });
}

function checkEveryLineReferenced(frames: VisualFrame[]): void {
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Maintaining Arc Consistency", () => {
    it("exposes the documented frame shape on the default input", () => {
        const frames = collect(mod.defaultInput);
        checkShape(frames);
        checkEveryLineReferenced(frames);
    });

    it("returns a valid solution exactly when brute force finds one", () => {
        for (let n = 3; n <= 5; n += 1) {
            const frames = collect({ variables: n });
            checkShape(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const solution = last.meta["solution"] as number[] | null;
            const expected = referenceSolutions(n);
            if (expected.length === 0) {
                expect(solution).toBeNull();
            } else {
                expect(solution).not.toBeNull();
                const found = solution as number[];
                expect(isValid(found, n)).toBe(true);
                expect(expected.some((candidate) => candidate.join(",") === found.join(","))).toBe(
                    true,
                );
            }
        }
    });

    it("is deterministic across two runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
