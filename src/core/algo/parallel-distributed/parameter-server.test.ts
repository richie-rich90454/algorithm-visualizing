/** parameter-server.test.ts - Convergence, sharding, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./parameter-server";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], dimensions: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(dimensions);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("ParameterServer", () => {
    const cases = [
        { targets: [1, -1, 2], workers: 3, shards: 2, rounds: 40, learningRate: 0.35 },
        { targets: [0.5, 2.5], workers: 4, shards: 1, rounds: 40, learningRate: 0.5 },
        { targets: [-2, 0, 3, 1], workers: 2, shards: 3, rounds: 40, learningRate: 0.25 },
    ];

    it("converges to the shared target", () => {
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.targets.length);
            const parameters = frames[frames.length - 1]!.meta["parameters"] as number[];
            parameters.forEach((value, i) => expect(value).toBeCloseTo(input.targets[i]!, 2));
        }
    });

    it("decreases the loss every round", () => {
        const frames = [...mod.run(cases[0]!)];
        const roundLosses = frames
            .filter((f) => f.meta["rounds"] !== undefined)
            .map((f) => Number(f.meta["loss"]));
        expect(roundLosses.length).toBe(40);
        for (let i = 1; i < roundLosses.length; i += 1)
            expect(roundLosses[i]!).toBeLessThan(roundLosses[i - 1]!);
    });

    it("assigns every dimension to its shard", () => {
        const frames = [...mod.run(cases[2]!)];
        for (const entity of frames[0]!.entities) {
            expect(entity.metadata["shard"]).toBe(Number(entity.metadata["index"]) % 3);
        }
    });

    it("exercises every pseudocode line in the default run", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    });

    it("is deterministic for the same input", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
