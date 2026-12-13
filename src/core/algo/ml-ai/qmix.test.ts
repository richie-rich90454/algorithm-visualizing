/**
 * qmix.test.ts - independent mixing oracle, monotonicity, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./qmix";
import type { VisualFrame } from "@/types";

interface Input {
    agentQ: number[][];
    state: number[];
    hyperWeights: number[][];
    hyperBias: number[];
    biasWeights: number[];
    biasBias: number;
    reward: number;
    gamma: number;
    nextAgentQ: number[][];
}

function softplus(value: number): number {
    return value > 30 ? value : Math.log(1 + Math.exp(value));
}

function oracle(input: Input): { weights: number[]; mix: number; bias: number; qTot: number; target: number; tdError: number } {
    const best = (values: number[]): number => values.reduce((top, value) => Math.max(top, value), -Infinity);
    const weights = input.agentQ.map((_q, index) => {
        let raw = input.hyperBias[index] ?? 0;
        for (let j = 0; j < input.state.length; j += 1) raw += (input.hyperWeights[index]?.[j] ?? 0) * (input.state[j] ?? 0);
        return softplus(raw);
    });
    const mix = input.agentQ.reduce((sum, q, index) => sum + best(q) * (weights[index] ?? 0), 0);
    let biasRaw = input.biasBias;
    for (let j = 0; j < input.state.length; j += 1) biasRaw += (input.biasWeights[j] ?? 0) * (input.state[j] ?? 0);
    const bias = Math.tanh(biasRaw);
    const qTot = mix + bias;
    const nextMix = input.nextAgentQ.reduce((sum, q, index) => sum + best(q) * (weights[index] ?? 0), 0);
    const target = input.reward + input.gamma * (nextMix + bias);
    return { weights, mix, bias, qTot, target, tdError: target - qTot };
}

function checkFrames(frames: VisualFrame[], agents: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(agents + 4);
        expect(frame.edges.length).toBe(agents + 3);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("QMIX", () => {
    it("matches an independent mixing oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.agentQ.length);
        const final = frames.at(-1)?.meta;
        const expected = oracle(input);
        expect(Number(final?.["qTot"])).toBeCloseTo(expected.qTot, 9);
        expect(Number(final?.["target"])).toBeCloseTo(expected.target, 9);
        expect(Number(final?.["tdError"])).toBeCloseTo(expected.tdError, 9);
        const weights = final?.["weights"] as number[];
        weights.forEach((weight, index) => expect(weight).toBeCloseTo(expected.weights[index] ?? 0, 9));
    });

    it("keeps every mixing weight positive and Q-total monotone", () => {
        const input = mod.defaultInput as Input;
        const weights = [...mod.run(input)].at(-1)?.meta["weights"] as number[];
        expect(weights.every((weight) => weight > 0)).toBe(true);

        const baseline = Number([...mod.run(input)].at(-1)?.meta["qTot"]);
        const raised: Input = {
            ...input,
            agentQ: input.agentQ.map((q, index) => (index === 1 ? q.map((value) => value + 0.5) : q)),
        };
        const raisedValue = Number([...mod.run(raised)].at(-1)?.meta["qTot"]);
        expect(raisedValue).toBeGreaterThan(baseline);
        expect(raisedValue - baseline).toBeCloseTo(0.5 * (weights[1] ?? 0), 9);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
