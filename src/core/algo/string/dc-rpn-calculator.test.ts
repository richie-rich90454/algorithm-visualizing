/** dc-rpn-calculator.test.ts - Independent RPN oracle, error handling, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./dc-rpn-calculator";
import type { VisualFrame } from "@/types";

interface Result {
    stack: number[];
    output: number[];
    error: string;
}

/** Independent scanner: walks characters instead of using a regular expression. */
function scan(program: string): string[] {
    const tokens: string[] = [];
    let i = 0;
    while (i < program.length) {
        const c = program[i] as string;
        if (/\s/.test(c)) {
            i += 1;
        } else if (/\d/.test(c) || (c === "_" && /\d/.test(program[i + 1] ?? ""))) {
            let j = i + 1;
            while (j < program.length && /\d/.test(program[j] as string)) j += 1;
            tokens.push(program.slice(i, j));
            i = j;
        } else if ("+-*/%dpcr".includes(c)) {
            tokens.push(c);
            i += 1;
        } else {
            i += 1;
        }
    }
    return tokens;
}

function toNumber(token: string): number {
    return token.startsWith("_") ? -Number(token.slice(1)) : Number(token);
}

/** Independent evaluator with a plain array stack and explicit error strings. */
function reference(program: string, maxSteps: number): Result {
    const stack: number[] = [];
    const output: number[] = [];
    let error = "";
    const tokens = scan(program);
    let steps = 0;
    for (const token of tokens) {
        if (steps >= maxSteps || error !== "") break;
        steps += 1;
        if (/^_?\d+$/.test(token)) {
            stack.push(toNumber(token));
        } else if ("+-*/%".includes(token)) {
            if (stack.length < 2) {
                error = "underflow";
                break;
            }
            const b = stack.pop() as number;
            const a = stack.pop() as number;
            if ((token === "/" || token === "%") && b === 0) {
                error = "zero";
                break;
            }
            if (token === "+") stack.push(a + b);
            else if (token === "-") stack.push(a - b);
            else if (token === "*") stack.push(a * b);
            else if (token === "/") stack.push(Math.trunc(a / b));
            else stack.push(a % b);
        } else if (token === "d") {
            if (stack.length < 1) {
                error = "underflow";
                break;
            }
            stack.push(stack[stack.length - 1] as number);
        } else if (token === "r") {
            if (stack.length < 2) {
                error = "underflow";
                break;
            }
            const top = stack.length - 1;
            const tmp = stack[top] as number;
            stack[top] = stack[top - 1] as number;
            stack[top - 1] = tmp;
        } else if (token === "c") {
            stack.length = 0;
        } else if (token === "p") {
            if (stack.length < 1) {
                error = "underflow";
                break;
            }
            output.push(stack[stack.length - 1] as number);
        }
    }
    return { stack, output, error };
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(input: unknown): Result {
    const final = drain(input).at(-1)!;
    return {
        stack: final.meta["stack"] as number[],
        output: final.meta["output"] as number[],
        error: final.meta["error"] as string,
    };
}

function checkFrames(input: unknown): void {
    const frames = drain(input);
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        const ids = frame.entities.map((e) => e.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const entity of frame.entities) {
            expect(["cell"]).toContain(entity.type);
            expect(entity.metadata["row"]).toBeTypeOf("number");
            expect(entity.metadata["col"]).toBeTypeOf("number");
        }
    });
}

describe("dc RPN Calculator", () => {
    it("matches the independent evaluator on the default program", () => {
        const input = mod.defaultInput as { program: string; maxSteps: number };
        checkFrames(input);
        const expected = reference(input.program, input.maxSteps);
        expect(finalMeta(input)).toEqual({ ...expected, error: "" });
    });

    it("matches on arithmetic, duplicates, swaps, and clears", () => {
        const cases = [
            "2 3 + 4 *",
            "10 3 %",
            "7 2 /",
            "_5 3 +",
            "1 2 r -",
            "1 2 d * p",
            "9 c 2 3 +",
            "1 2 3 d * p p",
        ];
        for (const program of cases) {
            const input = { program, maxSteps: 100 };
            expect(finalMeta(input), program).toEqual({ ...reference(program, 100), error: "" });
        }
    });

    it("reports underflow and division by zero without throwing", () => {
        for (const program of ["+", "1 /", "p", "d", "r", "1 0 /"]) {
            const input = { program, maxSteps: 100 };
            const result = finalMeta(input);
            expect(result.error.length, program).toBeGreaterThan(0);
            expect(() => drain(input)).not.toThrow();
        }
    });

    it("stops at the step budget", () => {
        const input = { program: "1 2 + 3 + 4 +", maxSteps: 3 };
        const result = finalMeta(input);
        expect(result).toEqual({ ...reference(input.program, input.maxSteps), error: "" });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(drain(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line), `line ${line}`).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(
            JSON.stringify(drain(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
