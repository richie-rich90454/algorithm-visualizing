/** L* hypothesis checked against the target language on all short words. */
import { describe, expect, it } from "vitest";
import mod from "./angluin-lstar-learning";
import type { VisualFrame } from "@/types";

interface Hypothesis {
    states: string[];
    start: string;
    accepting: string[];
    transitions: Record<string, Record<string, string>>;
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function simulate(hypothesis: Hypothesis, word: string): boolean {
    let state = hypothesis.start;
    for (const ch of word) {
        state = hypothesis.transitions[state]?.[ch] ?? hypothesis.start;
    }
    return hypothesis.accepting.includes(state);
}

function target(word: string, modulus: number): boolean {
    return word.split("").filter((ch) => ch === "a").length % modulus === 0;
}

function words(maxLength: number, alphabet: string[]): string[] {
    const out: string[] = [""];
    for (let length = 1; length <= maxLength; length += 1) {
        const previous = out.filter((word) => word.length === length - 1);
        for (const prefix of previous) for (const symbol of alphabet) out.push(prefix + symbol);
    }
    return out;
}

describe("Angluin L* Learning", () => {
    for (const modulus of [2, 3, 4]) {
        it(`learns the multiple-of-${modulus} language`, () => {
            const frames = [...mod.run({ modulus, maxRounds: 40 })];
            checkFrames(frames, modulus === 3);
            const final = frames[frames.length - 1];
            expect(final?.meta.equivalent).toBe(true);
            const hypothesis = final?.meta.hypothesis as unknown as Hypothesis;
            expect(hypothesis.states.length).toBeLessThanOrEqual(modulus);
            for (const word of words(6, ["a", "b"])) {
                expect(simulate(hypothesis, word)).toBe(target(word, modulus));
            }
        });
    }

    it("keeps the observation table prefix-closed and suffix-closed", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1];
        const S = final?.meta.S as string[];
        const E = final?.meta.E as string[];
        for (const word of S) {
            for (let length = 0; length <= word.length; length += 1) {
                expect(S).toContain(word.slice(0, length));
            }
        }
        for (const suffix of E) {
            for (let start = 0; start < suffix.length; start += 1) {
                expect(E).toContain(suffix.slice(start));
            }
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(JSON.stringify(second[second.length - 1]?.meta)).toBe(JSON.stringify(first[first.length - 1]?.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
