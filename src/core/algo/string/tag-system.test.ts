/**
 * tag-system.test.ts – Independent simulation oracle, halt and cycle flags,
 * frame shape, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./tag-system";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: direct simulation of the tag rule. */
function simulate(word: string, deletion: number, rules: Record<string, string>, maxSteps: number) {
    const seen = new Set<string>([word]);
    const words = [word];
    let current = word;
    let cycle = false;
    for (let stepCount = 0; stepCount < maxSteps && current.length >= deletion; stepCount += 1) {
        const next = current.slice(deletion) + (rules[current[0] as string] ?? "");
        words.push(next);
        current = next;
        if (seen.has(next)) {
            cycle = true;
            break;
        }
        seen.add(next);
    }
    return { words, cycle, halted: !cycle && current.length < deletion };
}

describe("Tag System", () => {
    it("matches the direct simulation step by step", () => {
        const rules = { a: "bc", b: "a", c: "aa" };
        const frames = collect({ word: "aba", deletion: 2, rules, maxSteps: 30 });
        const expected = simulate("aba", 2, rules, 30);
        const produced = frames
            .filter((frame) => frame.codeLineNumber === 4)
            .map((frame) => String(frame.meta["next"]));
        expect(produced).toEqual(expected.words.slice(1));
        const last = frames[frames.length - 1];
        expect(last?.meta["cycle"]).toBe(expected.cycle);
        expect(last?.meta["halted"]).toBe(expected.halted);
    });

    it("detects immediate halting when the word is shorter than the deletion number", () => {
        const frames = collect({ word: "ab", deletion: 3, rules: { a: "x" } });
        const last = frames[frames.length - 1];
        expect(last?.meta["halted"]).toBe(true);
        expect(last?.meta["cycle"]).toBe(false);
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});
