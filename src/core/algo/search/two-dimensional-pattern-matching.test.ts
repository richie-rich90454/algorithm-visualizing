/**
 * two-dimensional-pattern-matching.test.ts – Correctness, frame shape, and
 * termination checks against a naive two-dimensional scan.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./two-dimensional-pattern-matching";

interface GridInput {
    text: string[];
    pattern: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function pad(rows: string[]): string[] {
    const width = Math.max(1, ...rows.map((row) => row.length));
    return rows.map((row) => row.padEnd(width, " "));
}

function naive({ text, pattern }: GridInput): string[] {
    const t = pad(text);
    const p = pad(pattern);
    const found: string[] = [];
    for (let i = 0; i + p.length <= t.length; i += 1) {
        for (let j = 0; j + (p[0]?.length ?? 0) <= (t[0]?.length ?? 0); j += 1) {
            let ok = true;
            for (let r = 0; r < p.length && ok; r += 1) {
                for (let c = 0; c < (p[0]?.length ?? 0); c += 1) {
                    if (t[i + r]?.[j + c] !== p[r]?.[c]) {
                        ok = false;
                        break;
                    }
                }
            }
            if (ok) found.push(`${i},${j}`);
        }
    }
    return found.sort();
}

function finalOccurrences(frames: VisualFrame[]): string[] {
    const raw = (frames[frames.length - 1]?.meta["occurrences"] as string[]) ?? [];
    return [...raw].sort();
}

function checkFrames(frames: VisualFrame[], expectedCells: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBe(expectedCells);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(expectedCells);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("cell");
            expect(typeof entity.metadata["row"]).toBe("number");
            expect(typeof entity.metadata["col"]).toBe("number");
        }
        expect(frame.edges).toEqual([]);
    });
}

describe("Two-Dimensional Pattern Matching", () => {
    it("matches a naive 2D scan on the default input", () => {
        const input = mod.defaultInput as GridInput;
        const frames = collect(input);
        checkFrames(frames, pad(input.text).length * (pad(input.text)[0]?.length ?? 0));
        expect(finalOccurrences(frames)).toEqual(naive(input));
    });

    it("matches a naive 2D scan across several grids", () => {
        const cases: GridInput[] = [
            { text: ["AAAA", "AAAA"], pattern: ["AA", "AA"] },
            { text: ["XYX", "YXY", "XYX"], pattern: ["XY", "YX"] },
            { text: ["ABCDE"], pattern: ["CD"] },
            { text: ["ABC", "DEF", "GHI"], pattern: ["XYZ"] },
            { text: ["ab", "ab"], pattern: ["ab", "ab"] },
            { text: ["AB"], pattern: ["A", " "] },
        ];
        for (const grid of cases) {
            const frames = collect(grid);
            checkFrames(frames, pad(grid.text).length * (pad(grid.text)[0]?.length ?? 0));
            expect(finalOccurrences(frames)).toEqual(naive(grid));
        }
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("handles a pattern larger than the text", () => {
        const frames = collect({ text: ["A"], pattern: ["AA", "AA"] });
        expect(frames.length).toBeGreaterThan(0);
        expect(finalOccurrences(frames)).toEqual([]);
        for (const frame of frames) {
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
