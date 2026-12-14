/**
 * elementary-cellular-automaton.test.ts – Independent row-by-row oracle,
 * frame shape, line coverage, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./elementary-cellular-automaton";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: a plain array implementation with explicit XOR-style bits. */
function oracle(rule: number, width: number, generations: number): number[][] {
    const rows: number[][] = [];
    const first = new Array<number>(width).fill(0);
    first[Math.floor(width / 2)] = 1;
    rows.push(first);
    for (let g = 0; g < generations; g += 1) {
        const prev = rows[rows.length - 1] as number[];
        const next: number[] = [];
        for (let i = 0; i < width; i += 1) {
            const left = prev[(i - 1 + width) % width] as number;
            const self = prev[i] as number;
            const right = prev[(i + 1) % width] as number;
            const index = 4 * left + 2 * self + right;
            next.push((rule >> index) & 1);
        }
        rows.push(next);
    }
    return rows;
}

describe("Elementary Cellular Automaton", () => {
    for (const rule of [30, 90, 110, 150, 0, 255]) {
        it(`matches the oracle for rule ${rule}`, () => {
            const width = 21;
            const generations = 12;
            const frames = collect({ rule, width, generations });
            const last = frames[frames.length - 1];
            expect(last?.meta["rows"]).toEqual(oracle(rule, width, generations));
        });
    }

    it("yields well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
