/** brainfuck-interpreter.test.ts - Independent interpreter oracle, clamping, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./brainfuck-interpreter";
import type { VisualFrame } from "@/types";

interface RunResult {
    tape: number[];
    pointer: number;
    ip: number;
    steps: number;
}

/** Independent reference interpreter with a sparse tape and on-the-fly jumps. */
function reference(program: string, maxSteps: number, cells: number): RunResult {
    const tape = new Map<number, number>();
    const value = (): number => tape.get(pointer) ?? 0;
    let pointer = 0;
    let ip = 0;
    let steps = 0;

    const forward = (from: number): number => {
        let depth = 0;
        for (let i = from; i < program.length; i += 1) {
            if (program[i] === "[") depth += 1;
            else if (program[i] === "]") {
                depth -= 1;
                if (depth === 0) return i;
            }
        }
        return -1;
    };
    const backward = (from: number): number => {
        let depth = 0;
        for (let i = from; i >= 0; i -= 1) {
            if (program[i] === "]") depth += 1;
            else if (program[i] === "[") {
                depth -= 1;
                if (depth === 0) return i;
            }
        }
        return -1;
    };

    while (ip < program.length && steps < maxSteps) {
        const op = program[ip];
        if (op === ">") {
            pointer = Math.min(pointer + 1, cells - 1);
            ip += 1;
        } else if (op === "<") {
            pointer = Math.max(pointer - 1, 0);
            ip += 1;
        } else if (op === "+") {
            tape.set(pointer, (value() + 1) % 256);
            ip += 1;
        } else if (op === "-") {
            tape.set(pointer, (value() + 255) % 256);
            ip += 1;
        } else if (op === "[") {
            if (value() === 0) {
                const target = forward(ip);
                ip = target < 0 ? ip + 1 : target + 1;
            } else {
                ip += 1;
            }
        } else if (op === "]") {
            if (value() !== 0) {
                const target = backward(ip);
                ip = target < 0 ? ip + 1 : target + 1;
            } else {
                ip += 1;
            }
        } else {
            ip += 1;
        }
        steps += 1;
    }
    return {
        tape: Array.from({ length: cells }, (_, i) => tape.get(i) ?? 0),
        pointer,
        ip,
        steps,
    };
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], cells: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(cells);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(cells);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function runMeta(input: { program: string; maxSteps: number; cells: number }): RunResult {
    const final = drain(input).at(-1)!;
    return {
        tape: final.meta["tape"] as number[],
        pointer: final.meta["pointer"] as number,
        ip: final.meta["ip"] as number,
        steps: final.meta["steps"] as number,
    };
}

describe("Brainfuck Interpreter", () => {
    it("matches the independent interpreter on the default program", () => {
        const input = mod.defaultInput as { program: string; maxSteps: number; cells: number };
        checkFrames(drain(input), input.cells);
        expect(runMeta(input)).toEqual(reference(input.program, input.maxSteps, input.cells));
    });

    it("matches on nested loops", () => {
        const input = { program: "++[>++[>+<-]<-]>>", maxSteps: 300, cells: 8 };
        expect(runMeta(input)).toEqual(reference(input.program, input.maxSteps, input.cells));
    });

    it("clamps pointer movement at both ends", () => {
        const input = { program: "<<<+>>>++++", maxSteps: 100, cells: 5 };
        const result = runMeta(input);
        expect(result).toEqual(reference(input.program, input.maxSteps, input.cells));
        expect(result.pointer).toBe(3);
        expect(result.tape[0]).toBe(1);
        expect(result.tape[3]).toBe(4);
    });

    it("wraps cell values modulo 256", () => {
        const input = { program: "-", maxSteps: 10, cells: 4 };
        const result = runMeta(input);
        expect(result.tape[0]).toBe(255);
        expect(result).toEqual(reference(input.program, input.maxSteps, input.cells));
    });

    it("stops at the step budget", () => {
        const input = { program: "+[]", maxSteps: 20, cells: 4 };
        const result = runMeta(input);
        expect(result.steps).toBe(20);
        expect(result).toEqual(reference(input.program, input.maxSteps, input.cells));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(drain(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1)
            expect(used.has(line)).toBe(true);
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
