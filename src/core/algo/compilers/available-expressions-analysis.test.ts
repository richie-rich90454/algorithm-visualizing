/**
 * available-expressions-analysis.test.ts - Independent meet-over-all-paths
 * oracle by path enumeration, dataflow equation checks, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./available-expressions-analysis";

interface Input {
    blocks: string[][];
    edges: [number, number][];
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function operands(rhs: string): string[] {
    return rhs.split(/[^A-Za-z0-9_]+/).filter((token) => token.length > 0);
}

function lhsOf(statement: string): string {
    return statement.split("=")[0]?.trim() ?? "";
}

function exprOf(statement: string): string | null {
    const rhs = statement.split("=")[1]?.trim() ?? "";
    return /[+\-*/]/.test(rhs) && operands(rhs).length >= 2 ? rhs : null;
}

function universeOf(blocks: string[][]): string[] {
    const set = new Set<string>();
    for (const block of blocks) {
        for (const statement of block) {
            const expression = exprOf(statement);
            if (expression) set.add(expression);
        }
    }
    return [...set].sort();
}

function genOf(block: string[]): Set<string> {
    const available = new Set<string>();
    for (const statement of block) {
        const lhs = lhsOf(statement);
        for (const expression of [...available]) {
            if (operands(expression).includes(lhs)) available.delete(expression);
        }
        const expression = exprOf(statement);
        if (expression) available.add(expression);
    }
    return available;
}

function killOf(block: string[], universe: string[]): Set<string> {
    const killed = new Set<string>();
    for (const statement of block) {
        const lhs = lhsOf(statement);
        for (const expression of universe) {
            if (operands(expression).includes(lhs)) killed.add(expression);
        }
    }
    return killed;
}

function transfer(block: string[], current: Set<string>, universe: string[]): Set<string> {
    const gen = genOf(block);
    const kill = killOf(block, universe);
    const result = new Set<string>(gen);
    for (const expression of current) if (!kill.has(expression)) result.add(expression);
    return result;
}

function successors(node: number, edges: [number, number][]): number[] {
    return edges.filter(([from]) => from === node).map(([, to]) => to);
}

/** Enumerate every simple path from the entry to each block (the graph is a DAG). */
function pathsTo(target: number, edges: [number, number][]): number[][] {
    const result: number[][] = [];
    const walk = (node: number, path: number[]): void => {
        if (node === target) {
            result.push([...path]);
            return;
        }
        for (const next of successors(node, edges)) {
            if (path.includes(next)) continue;
            walk(next, [...path, next]);
        }
    };
    walk(0, [0]);
    return result;
}

function mop(blocks: string[][], edges: [number, number][]): { ins: string[][]; outs: string[][] } {
    const universe = universeOf(blocks);
    const ins: string[][] = blocks.map((_block, b) => {
        const paths = pathsTo(b, edges);
        if (paths.length === 0) return [...universe];
        let meet: Set<string> | null = null;
        for (const path of paths) {
            let current = new Set<string>();
            for (const block of path.slice(0, -1)) current = transfer(blocks[block]!, current, universe);
            if (meet === null) {
                meet = current;
            } else {
                const previous: Set<string> = meet;
                meet = new Set([...previous].filter((expression) => current.has(expression)));
            }
        }
        return [...(meet ?? new Set())].sort();
    });
    const outs = blocks.map((block, b) => [...transfer(block, new Set(ins[b]!), universe)].sort());
    return { ins, outs };
}

function finalMeta(frames: VisualFrame[], key: string): string[][] {
    return (frames.at(-1)?.meta[key] as string[][]) ?? [];
}

describe("Available expressions analysis", () => {
    const oracle = mop(input.blocks, input.edges);

    it("matches the meet-over-all-paths oracle", () => {
        const frames = collect();
        expect(finalMeta(frames, "inSets").map((set) => set.join(","))).toEqual(oracle.ins.map((set) => set.join(",")));
        expect(finalMeta(frames, "outSets").map((set) => set.join(","))).toEqual(oracle.outs.map((set) => set.join(",")));
    });

    it("satisfies the dataflow equations at the fixpoint", () => {
        const frames = collect();
        const ins = finalMeta(frames, "inSets");
        const outs = finalMeta(frames, "outSets");
        const gen = finalMeta(frames, "gen");
        const kill = finalMeta(frames, "kill");
        input.blocks.forEach((_block, b) => {
            const preds = input.edges.filter(([, to]) => to === b).map(([from]) => from);
            for (const p of preds) {
                for (const expression of ins[b]!) expect(outs[p]).toContain(expression);
            }
            const expected = [...new Set([...gen[b]!, ...ins[b]!.filter((expression) => !kill[b]!.includes(expression))])].sort();
            expect(outs[b]).toEqual(expected);
        });
    });

    it("keeps every set inside the expression universe", () => {
        const universe = universeOf(input.blocks);
        const frames = collect();
        for (const key of ["gen", "kill", "inSets", "outSets"]) {
            for (const set of finalMeta(frames, key)) {
                for (const expression of set) expect(universe).toContain(expression);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(input.blocks.length * 3);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_line, index) => index));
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
