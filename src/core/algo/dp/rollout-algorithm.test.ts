/**
 * rollout-algorithm.test.ts - Exact policy-evaluation oracle, policy
 * improvement guarantee, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rollout-algorithm";

interface Mdp {
    transition: number[][][];
    reward: number[][];
    gamma: number;
    policy: number[];
    sweeps: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Evaluate a policy to its fixed point by plain iteration. */
function evaluate(mdp: Mdp, policy: number[]): number[] {
    const S = mdp.reward.length;
    let v = new Array<number>(S).fill(0);
    for (let it = 0; it < 2000; it += 1) {
        v = v.map((_, s) => {
            const a = policy[s] ?? 0;
            let expected = 0;
            for (let t = 0; t < S; t += 1) expected += (mdp.transition[s]?.[a]?.[t] ?? 0) * (v[t] ?? 0);
            return (mdp.reward[s]?.[a] ?? 0) + mdp.gamma * expected;
        });
    }
    return v;
}

function qValues(mdp: Mdp, v: number[]): number[][] {
    const S = mdp.reward.length;
    const A = mdp.reward[0]?.length ?? 0;
    return Array.from({ length: S }, (_, s) =>
        Array.from({ length: A }, (_, a) => {
            let expected = 0;
            for (let t = 0; t < S; t += 1) expected += (mdp.transition[s]?.[a]?.[t] ?? 0) * (v[t] ?? 0);
            return (mdp.reward[s]?.[a] ?? 0) + mdp.gamma * expected;
        }),
    );
}

describe("Rollout Algorithm", () => {
    it("matches exact policy evaluation and never lowers the base value", () => {
        const mdp = { ...(mod.defaultInput as Mdp), sweeps: 300 };
        const frames = collect(mdp);
        const last = frames[frames.length - 1];

        const baseValue = evaluate(mdp, mdp.policy);
        const q = qValues(mdp, baseValue);
        const greedy = Array.from({ length: mdp.reward.length }, (_, s) => {
            let best = 0;
            for (let a = 1; a < (q[s]?.length ?? 0); a += 1) if ((q[s]?.[a] ?? 0) > (q[s]?.[best] ?? 0)) best = a;
            return best;
        });
        const improvedValue = evaluate(mdp, greedy);

        expect(last?.meta.policy).toEqual(greedy);
        for (let s = 0; s < baseValue.length; s += 1) {
            expect(improvedValue[s]).toBeGreaterThanOrEqual((baseValue[s] ?? 0) - 1e-9);
        }
        const reportedQ = last?.meta.q as number[][];
        for (let s = 0; s < q.length; s += 1) {
            for (let a = 0; a < (q[s]?.length ?? 0); a += 1) {
                expect(Math.abs((reportedQ[s]?.[a] ?? 0) - (q[s]?.[a] ?? 0))).toBeLessThan(1e-6);
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
