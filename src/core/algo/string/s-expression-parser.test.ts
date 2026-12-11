/** Independent tokenizer + stack parser as oracle, malformed input safety, frame shape, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./s-expression-parser";
import type { VisualFrame } from "@/types";

type Expr = string | Expr[];

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    }
}

/** Independent oracle: regex tokenizer plus an explicit stack, no shared code. */
function oracle(text: string): { result?: Expr | Expr[]; error: boolean } {
    const tokens = text.match(/\(|\)|[^\s()]+/g) ?? [];
    const top: Expr[] = [];
    const stack: Expr[][] = [];
    let current = top;
    for (const token of tokens) {
        if (token === "(") {
            const list: Expr[] = [];
            current.push(list);
            stack.push(current);
            current = list;
        } else if (token === ")") {
            if (stack.length === 0) return { error: true };
            current = stack.pop() as Expr[];
        } else {
            current.push(token);
        }
    }
    if (stack.length > 0) return { error: true };
    return { result: top.length === 1 ? (top[0] as Expr) : top, error: false };
}

function finalFrame(input: unknown): VisualFrame {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1] as VisualFrame;
}

describe("S-Expression Parser", () => {
    for (const text of ["(+ 1 (* 2 3))", "()", "a", "(a (b c) d)", "  (x) (y z)  ", "(((())))"]) {
        it(`matches the oracle for ${JSON.stringify(text)}`, () => {
            const expected = oracle(text);
            const frame = finalFrame({ text });
            expect(frame.meta["error"]).toBe(null);
            expect(frame.meta["result"]).toEqual(expected.result);
        });
    }

    for (const text of ["(", ")", "(a", "a)", "(()", "())"]) {
        it(`reports rather than throws on ${JSON.stringify(text)}`, () => {
            const frame = finalFrame({ text });
            expect(typeof frame.meta["error"]).toBe("string");
        });
    }

    it("keeps atoms as strings and nests lists", () => {
        expect(finalFrame({ text: "(1 (2 3))" }).meta["result"]).toEqual(["1", ["2", "3"]]);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
