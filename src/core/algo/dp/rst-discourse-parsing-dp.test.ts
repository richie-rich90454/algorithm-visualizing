/**
 * rst-discourse-parsing-dp.test.ts - Exhaustive binary-tree enumeration
 * cross-check, frame shape, full pseudocode coverage, termination, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./rst-discourse-parsing-dp";

function collect(input: unknown) {
    return [...mod.run(input)];
}

const STOP = new Set([
    "a", "an", "the", "of", "to", "and", "or", "in", "on", "at", "for", "from",
    "with", "by", "as", "is", "are", "was", "were", "be", "been", "had", "has",
    "have", "it", "its", "this", "that", "these", "those", "no", "not", "so",
]);

function words(text: string): string[] {
    return text.toLowerCase().match(/[a-z]+/g) ?? [];
}

/** Independent copy of the deterministic split score. */
function splitScore(edus: string[], i: number, k: number, j: number): number {
    const leftText = edus.slice(i, k + 1).join(" ");
    const rightText = edus.slice(k + 1, j + 1).join(" ");
    const leftWords = words(leftText);
    const rightWords = words(rightText);
    const leftSet = new Set(leftWords.filter((w) => !STOP.has(w)));
    const rightSet = new Set(rightWords.filter((w) => !STOP.has(w)));
    let shared = 0;
    for (const w of leftSet) {
        if (rightSet.has(w)) shared += 1;
    }
    const balance = Math.abs(leftWords.length - rightWords.length) * 0.25;
    const lowerRight = rightText.toLowerCase();
    const lowerLeft = leftText.toLowerCase();
    let bonus = 2;
    if (/\b(but|however|although|yet|though)\b/.test(lowerRight)) {
        bonus = 4;
    } else if (/\b(so|therefore|thus|because|hence)\b/.test(lowerRight)) {
        bonus = 4;
    } else if (/\bfor example\b|\bsuch as\b/.test(lowerRight)) {
        bonus = 3;
    } else if (/\bbecause\b/.test(lowerLeft)) {
        bonus = 3;
    }
    return bonus + shared - balance;
}

/** Exhaustive: every binary tree over the span, summing its split scores. */
function brute(edus: string[]): number {
    if (edus.length === 0) {
        return 0;
    }
    const span = (i: number, j: number): number[] => {
        if (i === j) {
            return [0];
        }
        const out: number[] = [];
        for (let k = i; k < j; k += 1) {
            const add = splitScore(edus, i, k, j);
            for (const l of span(i, k)) {
                for (const r of span(k + 1, j)) {
                    out.push(l + r + add);
                }
            }
        }
        return out;
    };
    return Math.max(...span(0, edus.length - 1));
}

function answer(edus: string[]): number {
    const frames = collect({ edus });
    const last = frames[frames.length - 1];
    return Number(last?.meta["answer"]);
}

describe("RstDiscourseParsingDp", () => {
    const cases: string[][] = [
        (mod.defaultInput as { edus: string[] }).edus,
        ["A cat sat.", "The cat slept.", "But the dog barked.", "So the cat ran."],
        ["We ran.", "Because it rained."],
        ["One EDU only."],
        [],
        ["First.", "Second.", "Third.", "Fourth.", "Fifth."],
        ["Alpha beta.", "Gamma delta.", "Alpha epsilon."],
    ];

    it("matches exhaustive binary-tree enumeration", () => {
        for (const edus of cases) {
            expect(answer(edus)).toBeCloseTo(brute(edus), 9);
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.trim().length).toBeGreaterThanOrEqual(10);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("references every pseudocode line and stays in range", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const seen = new Set<number>();
        for (const frame of frames) {
            const line = frame.codeLineNumber;
            expect(line).toBeTypeOf("number");
            expect(line as number).toBeGreaterThanOrEqual(0);
            expect(line as number).toBeLessThan(lines.length);
            seen.add(line as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("carries all seven education fields", () => {
        const education = mod.education;
        expect(education).toBeDefined();
        for (const field of [
            "intuition",
            "invariants",
            "correctness",
            "complexityRationale",
            "uses",
            "references",
            "workedExample",
        ] as const) {
            const value = education?.[field];
            if (Array.isArray(value)) {
                expect(value.length).toBeGreaterThan(0);
            } else {
                expect(String(value ?? "").trim().length).toBeGreaterThan(0);
            }
        }
    });
});
