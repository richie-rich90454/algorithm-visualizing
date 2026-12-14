/**
 * maddpg.test.ts - Correctness, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./maddpg";
import type { VisualFrame } from "@/types";

/** Deterministic mulberry32 generator used by the independent oracle. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Independent reference implementation of the two-agent update. */
function reference(episodes: number, learningRate: number, seed: number, coupling: number) {
    const rng = makeRng(seed);
    let w1 = 0.2;
    let b1 = 0;
    let w2 = 0.2;
    let b2 = 0;
    let q = 0;
    for (let episode = 1; episode <= episodes; episode += 1) {
        const s1 = 2 * rng() - 1;
        const s2 = 2 * rng() - 1;
        const a1 = Math.tanh(w1 * s1 + b1);
        const a2 = Math.tanh(w2 * s2 + b2);
        q = -((s1 + a1) ** 2 + (s2 + a2) ** 2 + coupling * (a1 - a2) ** 2);
        const dq1 = -2 * (s1 + a1) - 2 * coupling * (a1 - a2);
        const dq2 = -2 * (s2 + a2) + 2 * coupling * (a1 - a2);
        const g1 = dq1 * (1 - a1 * a1);
        const g2 = dq2 * (1 - a2 * a2);
        w1 += learningRate * g1 * s1;
        b1 += learningRate * g1;
        w2 += learningRate * g2 * s2;
        b2 += learningRate * g2;
    }
    return { w1, b1, w2, b2, q };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Multi-Agent DDPG", () => {
    it("matches an independent reference on the default input", () => {
        const input = mod.defaultInput as {
            episodes: number;
            learningRate: number;
            seed: number;
            coupling: number;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input.episodes, input.learningRate, input.seed, input.coupling);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["w1"])).toBeCloseTo(expected.w1, 10);
        expect(Number(final?.["b1"])).toBeCloseTo(expected.b1, 10);
        expect(Number(final?.["w2"])).toBeCloseTo(expected.w2, 10);
        expect(Number(final?.["b2"])).toBeCloseTo(expected.b2, 10);
        expect(Number(final?.["q"])).toBeCloseTo(expected.q, 10);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
