/**
 * live-variable-analysis.test.ts - Independent path-search oracle for
 * liveness, fixpoint minimality, frame shape, line coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./live-variable-analysis";

interface Block {
    name: string;
    def: string[];
    use: string[];
    succ: string[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Independent specification: v is live-in at b when some path from b reaches a
 * block that uses v without passing through a block that defines it first.
 * Plain graph search, no dataflow equations.
 */
function liveInBySearch(blocks: Block[], start: string, variable: string): boolean {
    const byName = new Map(blocks.map((block) => [block.name, block]));
    const stack = [start];
    const seen = new Set<string>();
    while (stack.length > 0) {
        const name = stack.pop() as string;
        if (seen.has(name)) continue;
        seen.add(name);
        const block = byName.get(name);
        if (!block) continue;
        if (block.use.includes(variable)) return true;
        if (block.def.includes(variable)) continue;
        stack.push(...block.succ);
    }
    return false;
}

function oracle(blocks: Block[]): { liveIn: Record<string, string[]>; liveOut: Record<string, string[]> } {
    const variables = [...new Set(blocks.flatMap((block) => [...block.def, ...block.use]))].sort();
    const liveIn: Record<string, string[]> = {};
    const liveOut: Record<string, string[]> = {};
    for (const block of blocks) {
        liveIn[block.name] = variables.filter((variable) => liveInBySearch(blocks, block.name, variable));
        liveOut[block.name] = variables.filter((variable) =>
            block.succ.some((successor) => liveInBySearch(blocks, successor, variable)),
        );
    }
    return { liveIn, liveOut };
}

function checkFrames(frames: VisualFrame[], blockCount: number): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(blockCount * 2);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(blockCount);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Live Variable Analysis", () => {
    const input = mod.defaultInput as { blocks: Block[] };

    it("matches the independent path-search oracle", () => {
        const frames = collect();
        checkFrames(frames, input.blocks.length);
        const last = frames.at(-1)!;
        const expected = oracle(input.blocks);
        expect(last.meta["liveIn"]).toEqual(expected.liveIn);
        expect(last.meta["liveOut"]).toEqual(expected.liveOut);
    });

    it("handles a straight-line graph and a self loop", () => {
        const straight: Block[] = [
            { name: "S0", def: ["x"], use: [], succ: ["S1"] },
            { name: "S1", def: [], use: ["x"], succ: [] },
        ];
        const straightLast = collect({ blocks: straight }).at(-1)!;
        expect(straightLast.meta["liveIn"]).toEqual(oracle(straight).liveIn);

        const selfLoop: Block[] = [
            { name: "L0", def: [], use: ["t"], succ: ["L0"] },
            { name: "L1", def: ["t"], use: [], succ: ["L0"] },
        ];
        const loopLast = collect({ blocks: selfLoop }).at(-1)!;
        expect(loopLast.meta["liveIn"]).toEqual(oracle(selfLoop).liveIn);
        expect(loopLast.meta["liveOut"]).toEqual(oracle(selfLoop).liveOut);
    });

    it("never marks a variable live past a definition with no later use", () => {
        const blocks: Block[] = [
            { name: "A", def: ["v"], use: [], succ: ["B"] },
            { name: "B", def: [], use: [], succ: [] },
        ];
        const last = collect({ blocks }).at(-1)!;
        expect(last.meta["liveIn"]).toEqual({ A: [], B: [] });
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input.blocks.length);
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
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
