/**
 * maximum-score-words-formed-by-letters.test.ts - Independent subset
 * enumeration oracle, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maximum-score-words-formed-by-letters";

interface Task {
    words: string[];
    letters: string[];
    scores: Record<string, number>;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every subset, recount its letters, and keep the best feasible score. */
function oracle(task: Task): number {
    const available = new Map<string, number>();
    for (const letter of task.letters) available.set(letter, (available.get(letter) ?? 0) + 1);
    const n = task.words.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const used = new Map<string, number>();
        let score = 0;
        for (let i = 0; i < n; i += 1) {
            if (((mask >> i) & 1) === 0) continue;
            for (const letter of task.words[i] ?? "") {
                used.set(letter, (used.get(letter) ?? 0) + 1);
                score += task.scores[letter] ?? 0;
            }
        }
        let fits = true;
        for (const [letter, count] of used) {
            if (count > (available.get(letter) ?? 0)) fits = false;
        }
        if (fits) best = Math.max(best, score);
    }
    return best;
}

describe("Maximum Score Words Formed by Letters", () => {
    it("matches exhaustive subset enumeration", () => {
        const cases: Task[] = [
            {
                words: ["ab", "bc", "cd"],
                letters: ["a", "b", "c", "d"],
                scores: { a: 1, b: 2, c: 3, d: 4 },
            },
            { words: ["a", "aa", "aaa"], letters: ["a", "a"], scores: { a: 1 } },
            { words: ["x", "y"], letters: ["x"], scores: { x: 5, y: 1 } },
            { words: ["dog", "cat"], letters: ["d", "o", "g", "c", "a"], scores: { d: 1, o: 1, g: 1, c: 2, a: 2 } },
        ];
        for (const task of cases) {
            const frames = collect(task);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(task)).toBe(oracle(task));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
