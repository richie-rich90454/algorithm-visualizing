/**
 * two-pass-assembler.test.ts - Independent two-loop assembler oracle, forward
 * reference resolution, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./two-pass-assembler";
import type { VisualFrame } from "@/types";

const OPCODES: Record<string, number> = {
    HALT: 0,
    LOAD: 1,
    STORE: 2,
    ADD: 3,
    SUB: 4,
    JMP: 5,
    JZ: 6,
    JNZ: 7,
};

interface Instruction {
    label: string;
    mnemonic: string;
    operand: string | null;
    size: number;
}

function collect(source?: string[]): VisualFrame[] {
    return [...mod.run(source ? { source } : mod.defaultInput)];
}

function parse(source: string[]): Instruction[] {
    return source
        .map((raw) => {
            const text = (raw.split(";")[0] ?? "").trim();
            const pieces = text.split(":");
            const hasLabel = pieces.length > 1;
            const label = hasLabel ? (pieces[0] ?? "").trim() : "";
            const body = (hasLabel ? pieces.slice(1).join(":") : text).trim().split(/\s+/);
            const mnemonic = body[0] ?? "";
            return {
                label,
                mnemonic,
                operand: body[1] ?? null,
                size: mnemonic === "HALT" ? 1 : 2,
            };
        })
        .filter((instruction) => instruction.mnemonic.length > 0);
}

/** Independent oracle: assign addresses first, then encode, with plain loops. */
function oracle(source: string[]): { symbols: Record<string, number>; code: number[] } {
    const instructions = parse(source);
    const symbols: Record<string, number> = {};
    let address = 0;
    for (const instruction of instructions) {
        if (instruction.label) symbols[instruction.label] = address;
        address += instruction.size;
    }
    const code: number[] = [];
    for (const instruction of instructions) {
        let operand: number | null = null;
        if (instruction.operand !== null) {
            operand = /^-?\d+$/.test(instruction.operand)
                ? Number(instruction.operand)
                : (symbols[instruction.operand] ?? 0);
        }
        code.push(OPCODES[instruction.mnemonic] ?? 0);
        if (instruction.size === 2) code.push(operand ?? 0);
    }
    return { symbols, code };
}

function checkFrames(frames: VisualFrame[], source: string[]): void {
    const labels = new Set(
        parse(source)
            .map((instruction) => instruction.label)
            .filter(Boolean),
    );
    expect(frames.length).toBeGreaterThan(3);
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(parse(source).length + labels.size);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
}

describe("Two-Pass Assembler", () => {
    const source = (mod.defaultInput as { source: string[] }).source;

    it("matches the independent assembler oracle", () => {
        const expected = oracle(source);
        const last = collect().at(-1)!;
        expect(last.meta["symbolTable"]).toEqual(expected.symbols);
        expect(last.meta["objectCode"]).toEqual(expected.code);
    });

    it("resolves a forward reference to a label defined later", () => {
        const last = collect().at(-1)!;
        const symbols = last.meta["symbolTable"] as Record<string, number>;
        const code = last.meta["objectCode"] as number[];
        expect(symbols["done"]).toBeGreaterThan(symbols["loop"] ?? 0);
        expect(code).toContain(symbols["done"]);
        expect(code).toContain(symbols["loop"]);
    });

    it("assembles a program with only backward references and no labels", () => {
        const program = ["LOAD 2", "SUB 1", "JMP 0", "HALT"];
        const expected = oracle(program);
        const last = collect(program).at(-1)!;
        expect(last.meta["symbolTable"]).toEqual(expected.symbols);
        expect(last.meta["objectCode"]).toEqual(expected.code);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect(), source);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
