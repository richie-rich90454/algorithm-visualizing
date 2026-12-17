/**
 * sort-characters-by-frequency.test.ts - Companion test.
 *
 * The oracle counts characters independently, orders the distinct characters
 * by count descending with first-seen as the tie-break, and repeats each one.
 * It shares no code with the module's bucket walk.
 */

import { describe, expect, it } from "vitest";
import mod from "./sort-characters-by-frequency";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function oracle(text: string): string {
    const firstSeen = new Map<string, number>();
    const counts = new Map<string, number>();
    [...text].forEach((character, index) => {
        if (!firstSeen.has(character)) firstSeen.set(character, index);
        counts.set(character, (counts.get(character) ?? 0) + 1);
    });
    return [...counts.keys()]
        .sort(
            (a, b) =>
                (counts.get(b) ?? 0) - (counts.get(a) ?? 0) ||
                (firstSeen.get(a) ?? 0) - (firstSeen.get(b) ?? 0),
        )
        .map((character) => character.repeat(counts.get(character) ?? 0))
        .join("");
}

describe("Sort Characters by Frequency", () => {
    it("matches the independent oracle on many strings", () => {
        const cases: string[] = [
            mod.defaultInput as string,
            "",
            "a",
            "aaaa",
            "tree",
            "mississippi",
            "aabbc",
            "xyzzyx",
        ];
        for (const text of cases) {
            const frames = collect(text);
            const last = frames[frames.length - 1];
            expect(last?.meta.result, JSON.stringify(text)).toBe(oracle(text));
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
            expect(frame.edges).toHaveLength(0);
            expect(frame.layout).toBe("text");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("character");
                expect(entity.id).toMatch(/^char-\d+$/);
                expect(typeof entity.label).toBe("string");
                expect(entity.label).toHaveLength(1);
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on degenerate inputs", () => {
        for (const text of ["", "a", "aaaaaaaaaaaaaaaa", "\u00e9\u00e9\u4e16"]) {
            const generator = mod.run(text);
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
