/**
 * enumerative-synthesis.test.ts – Verifies the synthesized program with an
 * independent evaluator and exhaustive enumeration of smaller programs.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./enumerative-synthesis";

interface Example {
    x: number;
    y: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function evaluate(expr: string, x: number): number {
    let pos = 0;
    const skip = (): void => {
        while (expr[pos] === " ") pos += 1;
    };
    const parse = (): number => {
        skip();
        if (expr[pos] === "(") {
            pos += 1;
            const a = parse();
            skip();
            const op = expr[pos] as string;
            pos += 1;
            const b = parse();
            skip();
            pos += 1;
            return op === "+" ? a + b : a * b;
        }
        const token = /^[a-z0-9]+/.exec(expr.slice(pos))?.[0] ?? "";
        pos += token.length;
        return token === "x" ? x : Number(token);
    };
    return parse();
}

function size(expr: string): number {
    if (!expr.startsWith("(")) return 1;
    const inner = expr.slice(1, -1);
    let depth = 0;
    for (let i = 0; i < inner.length; i += 1) {
        if (inner[i] === "(") depth += 1;
        else if (inner[i] === ")") depth -= 1;
        else if (depth === 0 && inner[i] === " ") {
            return 1 + size(inner.slice(0, i)) + size(inner.slice(i + 3));
        }
    }
    return 1;
}

function* allExprs(exprSize: number): Generator<string> {
    if (exprSize === 1) {
        yield "x";
        yield "0";
        yield "1";
        return;
    }
    for (let left = 1; left <= exprSize - 2; left += 2) {
        const right = exprSize - 1 - left;
        for (const l of allExprs(left)) {
            for (const r of allExprs(right)) {
                yield `(${l} + ${r})`;
                yield `(${l} * ${r})`;
            }
        }
    }
}

function matches(expr: string, examples: Example[]): boolean {
    return examples.every((example) => evaluate(expr, example.x) === example.y);
}

function checkFrames(frames: VisualFrame[], examples: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe((examples + 1) * 3);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe((examples + 1) * 3);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("cell");
            expect(typeof entity.metadata["row"]).toBe("number");
            expect(typeof entity.metadata["col"]).toBe("number");
        }
        expect(frame.edges).toEqual([]);
    });
}

describe("Enumerative Program Synthesis", () => {
    it("finds a program consistent with the examples and no smaller one works", () => {
        const input = mod.defaultInput as { examples: Example[]; maxSize: number };
        const frames = collect(input);
        checkFrames(frames, input.examples.length);
        const last = frames[frames.length - 1] as VisualFrame;
        const solution = last.meta["solution"] as string;
        expect(typeof solution).toBe("string");
        expect(matches(solution, input.examples)).toBe(true);
        for (let smaller = 1; smaller < size(solution); smaller += 2) {
            for (const expr of allExprs(smaller)) {
                expect(matches(expr, input.examples)).toBe(false);
            }
        }
    });

    it("reports failure when no program fits the size bound", () => {
        const input = {
            examples: [
                { x: 0, y: 0 },
                { x: 1, y: 10 },
            ],
            maxSize: 5,
        };
        const frames = collect(input);
        checkFrames(frames, input.examples.length);
        expect((frames[frames.length - 1] as VisualFrame).meta["solution"]).toBe(null);
    });

    it("solves a single example", () => {
        const input = { examples: [{ x: 2, y: 5 }], maxSize: 5 };
        const frames = collect(input);
        checkFrames(frames, 1);
        const solution = (frames[frames.length - 1] as VisualFrame).meta["solution"] as string;
        expect(evaluate(solution, 2)).toBe(5);
    });

    it("returns a terminal that already matches the examples", () => {
        const examples = [
            { x: 0, y: 0 },
            { x: 1, y: 1 },
            { x: 2, y: 2 },
        ];
        const frames = collect({ examples, maxSize: 5 });
        const solution = (frames[frames.length - 1] as VisualFrame).meta["solution"] as string;
        expect(solution).toBe("x");
        expect(examples.every((example) => evaluate(solution, example.x) === example.y)).toBe(true);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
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
