/** superinstruction-fusion.test.ts - Expansion oracle, stack semantics, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./superinstruction-fusion";
import type { VisualFrame } from "@/types";

interface Machine {
    stack: number[];
    vars: Record<string, number>;
}

/** Independent tiny stack machine used to compare the original and fused programs. */
function simulate(program: string[], initial: Record<string, number>): Machine {
    const stack: number[] = [];
    const vars = { ...initial };
    for (const instruction of program) {
        const [op = "", arg = ""] = instruction.trim().split(/\s+/);
        if (op === "LOAD") stack.push(vars[arg] ?? 0);
        else if (op === "PUSH") stack.push(Number(arg));
        else if (op === "ADD") {
            const b = stack.pop() as number;
            const a = stack.pop() as number;
            stack.push(a + b);
        } else if (op === "STORE") vars[arg] = stack.pop() as number;
    }
    return { stack, vars };
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(input: unknown, programLength: number): void {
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
        expect(frame.entities.filter((e) => e.metadata["row"] === 0)).toHaveLength(programLength);
        for (const entity of frame.entities) expect(entity.type).toBe("cell");
    });
}

function verify(input: { program: string[] }): void {
    const final = drain(input).at(-1)!;
    const expansion = final.meta["fusedExpansion"] as string[][];
    const fusedProgram = final.meta["fusedProgram"] as string[];
    expect(expansion.flat()).toEqual(input.program);
    expect(fusedProgram).toHaveLength(expansion.length);
    expect(final.meta["dispatchAfter"]).toBe(fusedProgram.length);
    expect(final.meta["dispatchBefore"]).toBe(input.program.length);
    const initial = { a: 2, b: 3, c: 0, d: 0 };
    expect(simulate(expansion.flat(), initial)).toEqual(simulate(input.program, initial));
}

describe("Superinstruction Fusion", () => {
    it("preserves the program and its semantics on the default input", () => {
        const input = mod.defaultInput as { program: string[] };
        checkFrames(input, input.program.length);
        verify(input);
        expect(drain(input).at(-1)!.meta["dispatchAfter"] as number).toBeLessThan(
            input.program.length,
        );
    });

    it("fuses and preserves several other programs", () => {
        const programs = [
            ["LOAD x", "ADD", "LOAD y", "STORE z"],
            ["LOAD p", "PUSH 2", "ADD", "LOAD q", "LOAD r", "ADD"],
            ["PUSH 1", "ADD", "ADD"],
            ["LOAD only", "STORE out"],
        ];
        for (const program of programs) {
            verify({ program });
        }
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
