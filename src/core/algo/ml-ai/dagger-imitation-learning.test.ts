/**
 * dagger-imitation-learning.test.ts - Independent replay of the aggregation
 * loop, convergence check, determinism, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./dagger-imitation-learning";
import type { VisualFrame } from "@/types";

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

const clamp = (value: number): number => Math.max(-1, Math.min(1, value));

function fit(states: number[], actions: number[]): [number, number] {
    const n = states.length;
    let ss = 0;
    let sa = 0;
    let sss = 0;
    let ssa = 0;
    for (let i = 0; i < n; i += 1) {
        const s = states[i]!;
        const a = actions[i]!;
        ss += s;
        sa += a;
        sss += s * s;
        ssa += s * a;
    }
    const slope = (n * ssa - ss * sa) / (n * sss - ss * ss);
    return [slope, (sa - slope * ss) / n];
}

function reference(seed: number, rounds: number, horizon: number, startsCount: number) {
    const rng = makeRng(seed);
    const states: number[] = [];
    const actions: number[] = [];
    for (let i = 0; i < 6; i += 1) {
        const state = -1 + 2 * rng();
        states.push(state);
        actions.push(clamp(-state));
    }
    const starts = Array.from({ length: startsCount }, () => -1 + 2 * rng());
    const errors: number[] = [];
    for (let round = 0; round < rounds; round += 1) {
        const [slope, intercept] = fit(states, actions);
        const visits: Array<{ state: number; action: number; expert: number }> = [];
        for (const start of starts) {
            let state = start;
            for (let h = 0; h < horizon; h += 1) {
                const action = clamp(slope * state + intercept);
                visits.push({ state, action, expert: clamp(-state) });
                state = clamp(state + action * 0.5);
            }
        }
        for (const visit of visits) {
            states.push(visit.state);
            actions.push(visit.expert);
        }
        errors.push(
            visits.reduce((sum, visit) => sum + Math.abs(visit.action - visit.expert), 0) /
                visits.length,
        );
    }
    const [slope, intercept] = fit(states, actions);
    return { states, actions, slope, intercept, errors };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect(lines).toEqual(new Set(mod.pseudocode?.map((_, index) => index) ?? []));
}

describe("DAgger Imitation Learning", () => {
    it("replays the aggregation loop independently", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta ?? {};
        const expected = reference(9, 6, 4, 3);
        expect(meta["dataStates"] as number[]).toEqual(expected.states);
        expect(meta["dataActions"] as number[]).toEqual(expected.actions);
        expect(Number(meta["slope"])).toBeCloseTo(expected.slope, 10);
        expect(Number(meta["intercept"])).toBeCloseTo(expected.intercept, 10);
        expect(Number(meta["size"])).toBe(expected.states.length);
    });

    it("converges toward the stabilizing expert", () => {
        const meta = [...mod.run(mod.defaultInput)].at(-1)?.meta ?? {};
        const slope = Number(meta["slope"]);
        const intercept = Number(meta["intercept"]);
        expect(Math.abs(slope + 1)).toBeLessThan(0.2);
        expect(Math.abs(intercept)).toBeLessThan(0.15);
        const errors = meta["errorHistory"] as number[];
        expect(errors[errors.length - 1]!).toBeLessThan(errors[0]! + 1e-12);
    });

    it("is reproducible for a fixed seed and changes with the seed", () => {
        const a = [...mod.run({ seed: 2 })].at(-1)?.meta;
        const b = [...mod.run({ seed: 2 })].at(-1)?.meta;
        const c = [...mod.run({ seed: 3 })].at(-1)?.meta;
        expect(a?.["dataStates"]).toEqual(b?.["dataStates"]);
        expect(a?.["dataStates"]).not.toEqual(c?.["dataStates"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
