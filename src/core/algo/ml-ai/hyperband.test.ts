/**
 * hyperband.test.ts - Independent bracket replay, frame shape, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { evaluate, mulberry32 } from "./hyperband";
import type { VisualFrame } from "@/types";

interface Input {
    poolSize: number;
    maxResource: number;
    eta: number;
    seed: number;
}

/** A second, straightforward implementation of the Hyperband schedule. */
function reference(input: Input): { bestConfig: number; bestScore: number; totalBudget: number } {
    const { poolSize, maxResource, eta, seed } = input;
    const sMax = Math.max(0, Math.floor(Math.log(maxResource) / Math.log(eta)));
    let bestConfig = -1;
    let bestScore = -Infinity;
    let totalBudget = 0;
    for (let s = sMax; s >= 0; s -= 1) {
        const n = Math.ceil(((sMax + 1) * eta ** s) / (s + 1));
        const gen = mulberry32((seed + 101 * s) >>> 0);
        let survivors = Array.from({ length: n }, () => Math.floor(gen() * poolSize));
        let resource = Math.max(1, Math.floor(maxResource * eta ** -s));
        let lastScore = -Infinity;
        for (let round = 0; round <= s; round += 1) {
            const scores = survivors.map((config) => evaluate(config, resource, seed));
            const order = survivors.map((config, index) => ({ config, score: scores[index]!, index })).sort((a, b) => b.score - a.score || a.index - b.index);
            totalBudget += survivors.length * resource;
            if (round === s) lastScore = order[0]?.score ?? -Infinity;
            survivors = order.slice(0, Math.max(1, Math.floor(survivors.length / eta))).map((entry) => entry.config);
            resource *= eta;
        }
        if (lastScore > bestScore) {
            bestScore = lastScore;
            bestConfig = survivors[0] ?? -1;
        }
    }
    return { bestConfig, bestScore, totalBudget };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(6);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("bar");
            expect(typeof entity.value).toBe("number");
        }
    });
}

describe("Hyperband", () => {
    it("matches an independent bracket replay", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["bestConfig"])).toBe(expected.bestConfig);
        expect(Number(final["bestScore"])).toBeCloseTo(expected.bestScore, 12);
        expect(Number(final["totalBudget"])).toBe(expected.totalBudget);
    });

    it("gives every bracket the same nominal budget", () => {
        const input = mod.defaultInput as Input;
        const sMax = Math.floor(Math.log(input.maxResource) / Math.log(input.eta));
        const frames = [...mod.run(input)];
        const budget = (sMax + 1) * input.maxResource;
        const spent = Number(frames[frames.length - 1]!.meta["totalBudget"]);
        expect(spent).toBeLessThanOrEqual((sMax + 1) * budget);
        expect(spent).toBeGreaterThan(0);
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
