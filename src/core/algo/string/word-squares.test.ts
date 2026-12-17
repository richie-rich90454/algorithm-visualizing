/**
 * word-squares.test.ts – Brute-force oracle, frame shape, coverage,
 * determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./word-squares";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every tuple of same-length words. */
function bruteForce(words: string[]): string[][] {
    const unique = [...new Set(words)];
    const squares: string[][] = [];
    for (const size of new Set(unique.map((word) => word.length))) {
        const group = unique.filter((word) => word.length === size);
        const rows: string[] = [];
        const walk = (row: number): void => {
            if (row === size) {
                squares.push(rows.slice());
                return;
            }
            for (const word of group) {
                rows.push(word);
                walk(row + 1);
                rows.pop();
            }
        };
        walk(0);
    }
    return squares
        .filter((square) =>
            square.every((word, row) => word === square.map((other) => other[row]).join("")),
        )
        .map((square) => square.slice())
        .sort((a, b) => a.join("/").localeCompare(b.join("/")));
}

describe("Word Squares", () => {
    it("finds exactly the squares the brute-force oracle finds", () => {
        const words = ["area", "ball", "lady", "lead", "wall"];
        const frames = collect({ words });
        const last = frames[frames.length - 1];
        const found = (last?.meta["squares"] as string[][])
            .map((square) => square.slice())
            .sort((a, b) => a.join("/").localeCompare(b.join("/")));
        expect(found).toEqual(bruteForce(words));
    });

    it("handles a dictionary with no squares", () => {
        const frames = collect({ words: ["abc", "def", "ghi"] });
        const last = frames[frames.length - 1];
        expect(last?.meta["found"]).toBe(0);
    });

    it("finds a square that repeats a single word", () => {
        const frames = collect({ words: ["aa"] });
        const last = frames[frames.length - 1];
        expect((last?.meta["squares"] as string[][]).map((s) => s.slice())).toEqual([["aa", "aa"]]);
    });

    it("yields well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
