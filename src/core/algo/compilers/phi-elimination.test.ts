/**
 * phi-elimination.test.ts - Symbolic parallel-copy oracle: run the emitted
 * sequential code on symbolic values and check that every destination ends up
 * holding its original source. Also checks that all phis are removed, critical
 * edges are split, frames are well formed, and the run is deterministic.
 */

import { describe, expect, it } from "vitest";
import mod from "./phi-elimination";
import type { VisualFrame } from "@/types";

interface Input {
    blocks: Array<{
        succ: number[];
        phis: Array<{ variable: string; operands: string[] }>;
        stmts: Array<{ def: string; use: string | null }>;
    }>;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function parsePlan(entries: string[]): Map<string, string[]> {
    const result = new Map<string, string[]>();
    for (const entry of entries) {
        const [key, body = ""] = entry.split("|");
        result.set(key as string, body.length > 0 ? body.split(/[,;]/).filter((copy) => copy.length > 0) : []);
    }
    return result;
}

/** Independent oracle: symbolic execution of the sequential copy sequence. */
function checkParallelSemantics(parallel: Map<string, string[]>, emitted: Map<string, string[]>): void {
    expect(parallel.size).toBe(emitted.size);
    for (const [key, intended] of parallel) {
        const sequence = emitted.get(key);
        expect(sequence).toBeDefined();
        const env = new Map<string, string>();
        const read = (name: string): string => env.get(name) ?? name;
        for (const copy of sequence as string[]) {
            const [dest, src] = copy.split("<-") as [string, string];
            env.set(dest, read(src));
        }
        for (const copy of intended) {
            const [dest, src] = copy.split("<-") as [string, string];
            expect(read(dest)).toBe(src);
        }
    }
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(frame.entities.length).toBeGreaterThanOrEqual(input.blocks.length);
    });
}

describe("Phi Elimination", () => {
    const input = mod.defaultInput as Input;

    it("turns every phi into a parallel copy per incoming edge", () => {
        const final = collect(input).at(-1)!;
        const parallel = parsePlan(final.meta["parallel"] as string[]);
        let expected = 0;
        input.blocks.forEach((block, target) => {
            const predecessors = input.blocks.flatMap((other, index) => (other.succ.includes(target) ? [index] : []));
            block.phis.forEach((phi) => {
                phi.operands.forEach((operand, index) => {
                    if (operand.length === 0) return;
                    expected += 1;
                    const key = `${predecessors[index]}->${target}`;
                    expect(parallel.get(key)).toContain(`${phi.variable}<-${operand}`);
                });
            });
        });
        expect([...parallel.values()].reduce((sum, list) => sum + list.length, 0)).toBe(expected);
        expect(final.meta["phisRemaining"]).toBe(0);
    });

    it("emits sequential code with the same semantics as the parallel copies", () => {
        const final = collect(input).at(-1)!;
        const parallel = parsePlan(final.meta["parallel"] as string[]);
        const emitted = parsePlan(final.meta["emitted"] as string[]);
        checkParallelSemantics(parallel, emitted);
    });

    it("splits the critical edge and breaks cycles with a temporary", () => {
        const final = collect(input).at(-1)!;
        expect(final.meta["criticalEdges"]).toContain("1->2");
        expect(Number(final.meta["temps"])).toBeGreaterThanOrEqual(1);
        const emitted = parsePlan(final.meta["emitted"] as string[]);
        const cycle = emitted.get("2->1") as string[];
        expect(cycle.some((copy) => copy.startsWith("t"))).toBe(true);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(input);
        checkFrames(frames, input);
        const seen = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...seen].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
