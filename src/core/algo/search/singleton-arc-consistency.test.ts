/**
 * singleton-arc-consistency.test.ts – Correctness, frame-shape, termination
 * and determinism checks for Singleton Arc Consistency.
 */

import { describe, expect, it } from "vitest";
import sac, {
    enforceArcConsistency,
    sacTrace,
    singletonArcConsistency,
    type BinaryConstraint,
    type SacInput,
} from "./singleton-arc-consistency";

interface Problem {
    variables: string[];
    domains: Record<string, number[]>;
    constraints: BinaryConstraint[];
}

function framesFor(input: unknown) {
    return [...sac.run(input)];
}

function copyDomains(domains: Record<string, number[]>): Record<string, number[]> {
    const out: Record<string, number[]> = {};
    for (const key of Object.keys(domains)) out[key] = [...(domains[key] as number[])];
    return out;
}

function allowed(
    constraints: BinaryConstraint[],
    a: string,
    b: string,
    x: number,
    y: number,
): boolean {
    for (const c of constraints) {
        if (c.a === a && c.b === b) return c.allowed.some(([p, q]) => p === x && q === y);
        if (c.a === b && c.b === a) return c.allowed.some(([p, q]) => q === x && p === y);
    }
    return true;
}

/** Independent brute force: every complete consistent assignment. */
function solutions(problem: Problem): Array<Record<string, number>> {
    const out: Array<Record<string, number>> = [];
    const assign: Record<string, number> = {};
    const rec = (i: number): void => {
        if (i === problem.variables.length) {
            out.push({ ...assign });
            return;
        }
        const v = problem.variables[i] as string;
        for (const a of problem.domains[v] ?? []) {
            let ok = true;
            for (let t = 0; t < i; t += 1) {
                const u = problem.variables[t] as string;
                if (!allowed(problem.constraints, v, u, a, assign[u] as number)) {
                    ok = false;
                    break;
                }
            }
            if (!ok) continue;
            assign[v] = a;
            rec(i + 1);
            delete assign[v];
        }
    };
    rec(0);
    return out;
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = sac.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(sac.visualType);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

const extraProblem: Problem = {
    variables: ["X", "Y", "Z"],
    domains: { X: [1, 2, 3], Y: [1, 2, 3], Z: [1, 2, 3] },
    constraints: [
        {
            a: "X",
            b: "Y",
            allowed: [
                [1, 2],
                [1, 3],
                [2, 1],
                [2, 3],
                [3, 1],
                [3, 2],
            ],
        },
        {
            a: "Y",
            b: "Z",
            allowed: [
                [1, 2],
                [1, 3],
                [2, 1],
                [2, 3],
                [3, 1],
                [3, 2],
            ],
        },
    ],
};

describe("Singleton Arc Consistency", () => {
    it("proves the two-color triangle unsatisfiable", () => {
        const result = singletonArcConsistency(sac.defaultInput as SacInput);
        expect(result).toEqual({ A: [], B: [], C: [] });
        const events = sacTrace(sac.defaultInput as SacInput);
        expect(events.some((event) => event.kind === "remove")).toBe(true);
    });

    it("never removes a value that belongs to a solution", () => {
        const result = singletonArcConsistency(extraProblem);
        const all = solutions(extraProblem);
        expect(all.length).toBeGreaterThan(0);
        for (const solution of all) {
            for (const v of extraProblem.variables) {
                expect(result[v]).toContain(solution[v]);
            }
        }
    });

    it("is a fixpoint: the result is arc-consistent and idempotent", () => {
        const result = singletonArcConsistency(extraProblem);
        const copy = copyDomains(result);
        expect(enforceArcConsistency(copy, extraProblem.constraints)).toBe(true);
        expect(copy).toEqual(result);
        const again = singletonArcConsistency({ ...extraProblem, domains: result });
        expect(again).toEqual(result);
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(sac.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = sac.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        const first = framesFor(sac.defaultInput);
        const second = framesFor(sac.defaultInput);
        expect(second).toEqual(first);
    });
});
