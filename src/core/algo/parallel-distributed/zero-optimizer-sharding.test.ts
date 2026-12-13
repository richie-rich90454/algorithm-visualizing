/**
 * zero-optimizer-sharding.test.ts - Reference update, memory accounting,
 * shard ownership, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./zero-optimizer-sharding";
import type { VisualFrame } from "@/types";

const PARAMS = [0.5, -0.4, 0.3, -0.2, 0.1, 0.6, -0.5, 0.2];

function referenceMemory(stage: number, ranks: number, count: number): number {
    const optimizer = stage >= 1 ? (3 * count) / ranks : 3 * count;
    const gradient = stage >= 2 ? count / ranks : count;
    const parameter = stage >= 3 ? count / ranks : count;
    return parameter + gradient + optimizer;
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)] as VisualFrame[];
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBe((frame.meta["ranks"] as number) * (frame.meta["parameterCount"] as number));
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
    });
    if (requireAllLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(used.size).toBe(mod.pseudocode?.length ?? 0);
    }
}

describe("ZeRO optimizer sharding", () => {
    it("performs the same parameter update as replicated SGD", () => {
        const learningRate = 0.25;
        const targets = [0.1, 0.1, -0.2, 0.3, 0, 0, 0.4, -0.1];
        const frames = framesFor({ ranks: 4, stage: 3, learningRate, params: PARAMS, targets });
        checkFrames(frames, true);
        const final = frames.at(-1)!;
        const expected = PARAMS.map((value, index) => value - learningRate * (value - targets[index]!));
        const actual = final.meta["paramsAfter"] as number[];
        actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index]!, 12));
    });

    it("accounts for memory exactly at every stage", () => {
        for (const stage of [0, 1, 2, 3]) {
            const frames = framesFor({ ranks: 4, stage, params: PARAMS });
            const final = frames.at(-1)!;
            expect(Number(final.meta["memoryPerRank"])).toBeCloseTo(referenceMemory(stage, 4, PARAMS.length), 12);
            expect(Number(final.meta["baselineMemory"])).toBe(5 * PARAMS.length);
        }
        const memories = [0, 1, 2, 3].map((stage) => Number(framesFor({ ranks: 4, stage }).at(-1)!.meta["memoryPerRank"]));
        expect(memories[3]).toBeLessThan(memories[2]!);
        expect(memories[2]).toBeLessThan(memories[1]!);
        expect(memories[1]).toBeLessThan(memories[0]!);
    });

    it("assigns each sharded component to exactly one rank", () => {
        for (const stage of [1, 2, 3]) {
            const final = framesFor({ ranks: 4, stage, params: PARAMS }).at(-1)!;
            const ranks = Number(final.meta["ranks"]);
            for (const component of ["P", "G", "O"]) {
                for (let parameter = 0; parameter < PARAMS.length; parameter += 1) {
                    const holders = final.entities.filter((entity) => {
                        const label = String(entity.metadata["components"]);
                        return entity.metadata["col"] === parameter && label.includes(component);
                    });
                    const sharded = component === "P" ? stage >= 3 : component === "G" ? stage >= 2 : stage >= 1;
                    expect(holders.length).toBe(sharded ? 1 : ranks);
                }
            }
        }
    });

    it("is deterministic across runs", () => {
        const first = framesFor(mod.defaultInput).at(-1)!;
        const second = framesFor(mod.defaultInput).at(-1)!;
        expect(first.meta["paramsAfter"]).toEqual(second.meta["paramsAfter"]);
        expect(first.meta["memoryPerRank"]).toBe(second.meta["memoryPerRank"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
