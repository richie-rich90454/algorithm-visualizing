/**
 * physarum-slime-mold.test.ts - Independent mass-balance oracle, nonnegative
 * trail, agent conservation, frame shape, pseudocode coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./physarum-slime-mold";

interface Input {
    width: number;
    height: number;
    agents: number;
    steps: number;
    seed: number;
    sensorAngle: number;
    sensorDistance: number;
    turnAngle: number;
    deposit: number;
    decay: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Closed form of T_k = decay * (T_{k-1} + agents * deposit), T_0 = 0. */
function oracleTotal(input: Input, k: number): number {
    const depositTotal = input.agents * input.deposit;
    return (depositTotal * input.decay * (1 - input.decay ** k)) / (1 - input.decay);
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(input.width * input.height);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
        expect(frame.meta["agents"]).toBe(input.agents);
        const trail = frame.meta["trail"] as number[];
        expect(trail.length).toBe(input.width * input.height);
        expect(trail.every((value) => value >= 0)).toBe(true);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Physarum Transport Network", () => {
    it("matches the independent mass-balance closed form", () => {
        const input = mod.defaultInput as Input;
        const frames = collect(input);
        const deposits = frames.filter((frame) => frame.codeLineNumber === 3);
        const diffused = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(deposits.length).toBe(input.steps);
        expect(diffused.length).toBe(input.steps);
        for (let k = 1; k <= input.steps; k += 1) {
            const previous = oracleTotal(input, k - 1);
            expect(deposits[k - 1]!.meta["totalTrail"] as number).toBeCloseTo(
                previous + input.agents * input.deposit,
                4,
            );
            expect(diffused[k - 1]!.meta["totalTrail"] as number).toBeCloseTo(
                oracleTotal(input, k),
                4,
            );
        }
    });

    it("keeps agents on the grid and the count fixed", () => {
        const input = mod.defaultInput as Input;
        for (const frame of collect(input)) {
            expect(frame.entities.length).toBe(input.width * input.height);
            for (const entity of frame.entities) {
                const row = Number(entity.metadata["row"]);
                const col = Number(entity.metadata["col"]);
                expect(row).toBeGreaterThanOrEqual(0);
                expect(row).toBeLessThan(input.height);
                expect(col).toBeGreaterThanOrEqual(0);
                expect(col).toBeLessThan(input.width);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect(), mod.defaultInput as Input);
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
