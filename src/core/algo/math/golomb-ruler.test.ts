/** Brute-force optimal-length oracle, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./golomb-ruler";
import type { VisualFrame } from "@/types";

function isGolomb(marks: number[]): boolean {
    const seen = new Set<number>();
    for (let i = 0; i < marks.length; i += 1) {
        for (let j = i + 1; j < marks.length; j += 1) {
            const distance = (marks[j] as number) - (marks[i] as number);
            if (seen.has(distance)) return false;
            seen.add(distance);
        }
    }
    return true;
}

function completionExists(marks: number[], start: number, n: number, limit: number): boolean {
    if (marks.length === n) return true;
    for (let value = start; value <= limit; value += 1) {
        marks.push(value);
        if (isGolomb(marks) && completionExists(marks, value + 1, n, limit)) {
            marks.pop();
            return true;
        }
        marks.pop();
    }
    return false;
}

/** Smallest ruler length found by exhaustive combination search. */
function bruteMin(n: number): number {
    for (let length = 0; ; length += 1) {
        if (completionExists([0], 1, n, length)) return length;
    }
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Golomb Ruler", () => {
    for (const n of [2, 3, 4, 5]) {
        it(`finds the optimal length for ${n} marks`, () => {
            const frames = [...mod.run({ marks: n })];
            const meta = frames[frames.length - 1]?.meta;
            const result = meta?.["result"] as number[];
            const optimal = meta?.["optimal"] as number;
            expect(optimal).toBe(bruteMin(n));
            expect(result.length).toBe(n);
            expect(result[0]).toBe(0);
            expect(result[result.length - 1]).toBe(optimal);
            expect(isGolomb(result)).toBe(true);
        });
    }

    it("keeps frames well shaped", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("is deterministic and terminates", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
