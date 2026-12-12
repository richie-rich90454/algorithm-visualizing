/**
 * cyk-parser.test.ts – Correctness against a recursive descent oracle,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cyk-parser";

interface Rule {
    lhs: string;
    rhs: string[];
}

interface CykInput {
    grammar: Rule[];
    start: string;
    tokens: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function derives(grammar: Rule[], symbol: string, tokens: string[], i: number, j: number, depth = 0): boolean {
    if (depth > tokens.length + 2) return false;
    for (const rule of grammar) {
        if (rule.lhs !== symbol) continue;
        if (rule.rhs.length === 1) {
            if (j === i + 1 && rule.rhs[0] === tokens[i]) return true;
        } else {
            for (let k = i + 1; k < j; k += 1) {
                if (
                    derives(grammar, rule.rhs[0] as string, tokens, i, k, depth + 1) &&
                    derives(grammar, rule.rhs[1] as string, tokens, k, j, depth + 1)
                ) {
                    return true;
                }
            }
        }
    }
    return false;
}

function oracle({ grammar, start, tokens }: CykInput): boolean {
    return derives(grammar, start, tokens, 0, tokens.length);
}

function checkFrames(frames: VisualFrame[], tokens: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const expectedCells = (tokens * (tokens + 1)) / 2;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBe(expectedCells);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(expectedCells);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("cell");
            expect(typeof entity.metadata["row"]).toBe("number");
            expect(typeof entity.metadata["col"]).toBe("number");
        }
        expect(frame.edges).toEqual([]);
    });
}

describe("CYK Parsing", () => {
    it("agrees with the recursive oracle on the default input", () => {
        const input = mod.defaultInput as CykInput;
        const frames = collect(input);
        checkFrames(frames, input.tokens.length);
        expect(Boolean(frames[frames.length - 1]?.meta["accepted"])).toBe(oracle(input));
    });

    it("agrees with the recursive oracle across grammars and strings", () => {
        const grammar: Rule[] = [
            { lhs: "S", rhs: ["A", "B"] },
            { lhs: "A", rhs: ["A", "A"] },
            { lhs: "A", rhs: ["a"] },
            { lhs: "B", rhs: ["B", "B"] },
            { lhs: "B", rhs: ["b"] },
        ];
        const strings = [
            ["a", "b"],
            ["a", "a", "b", "b"],
            ["a", "b", "a", "b"],
            ["b", "a"],
            ["a", "a", "a", "b", "b"],
            ["b", "b", "b"],
        ];
        for (const tokens of strings) {
            const input = { grammar, start: "S", tokens };
            const frames = collect(input);
            checkFrames(frames, tokens.length);
            expect(Boolean(frames[frames.length - 1]?.meta["accepted"])).toBe(oracle(input));
        }
    });

    it("handles an empty input string", () => {
        const input = { grammar: (mod.defaultInput as { grammar: { lhs: string; rhs: string[] }[] }).grammar, start: "S", tokens: [] as string[] };
        const frames = collect(input);
        expect(frames.length).toBeGreaterThan(0);
        expect(Boolean(frames[frames.length - 1]?.meta["accepted"])).toBe(false);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
