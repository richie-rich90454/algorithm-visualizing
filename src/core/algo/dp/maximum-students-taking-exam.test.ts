import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maximum-students-taking-exam";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Try every subset of usable seats and keep the largest legal one. */
function bruteForce(seats: string[]): number {
    const usable: Array<[number, number]> = [];
    for (let row = 0; row < seats.length; row += 1) {
        const line = seats[row] ?? "";
        for (let col = 0; col < line.length; col += 1) {
            if (line[col] === ".") usable.push([row, col]);
        }
    }
    let best = 0;
    for (let mask = 0; mask < 1 << usable.length; mask += 1) {
        const chosen: Array<[number, number]> = [];
        let count = 0;
        let legal = true;
        for (let i = 0; i < usable.length && legal; i += 1) {
            if (((mask >> i) & 1) === 0) continue;
            const cell = usable[i];
            if (!cell) continue;
            for (const [row, col] of chosen) {
                if (Math.abs(row - cell[0]) <= 1 && Math.abs(col - cell[1]) <= 1) {
                    legal = false;
                    break;
                }
            }
            chosen.push(cell);
            count += 1;
        }
        if (legal) best = Math.max(best, count);
    }
    return best;
}

describe("MaximumStudentsTakingExam", () => {
    it("yields well-formed frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const seen = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("matches exhaustive subset search", () => {
        const cases = [
            { seats: ["#.####", ".#####", "#.####", "#####."] },
            { seats: [".#.", "...", ".#."] },
            { seats: ["....", "....", "...."] },
            { seats: ["..", ".."] },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(bruteForce(input.seats));
        }
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(5000);
    });
});
