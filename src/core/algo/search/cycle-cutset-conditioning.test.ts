/**
 * cycle-cutset-conditioning.test.ts – Correctness, frame-shape, termination and
 * determinism checks for Cycle Cutset Conditioning.
 */

import { describe, expect, it } from "vitest";
import cycleCutset, {
    cycleCutsetSolve,
    findCycleCutset,
    type CutsetConstraint,
} from "./cycle-cutset-conditioning";

function framesFor(input: unknown) {
    return [...cycleCutset.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = cycleCutset.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(cycleCutset.visualType);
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

function bruteForce(
    variables: string[],
    domains: Record<string, number[]>,
    constraints: CutsetConstraint[],
): Record<string, number> | null {
    const assignment: Record<string, number> = {};
    const ok = (v: string, value: number): boolean => {
        for (const c of constraints) {
            if (c.a === v && assignment[c.b] !== undefined) {
                if (!c.allowed.some(([x, y]) => x === value && y === assignment[c.b])) return false;
            }
            if (c.b === v && assignment[c.a] !== undefined) {
                if (!c.allowed.some(([x, y]) => x === assignment[c.a] && y === value)) return false;
            }
        }
        return true;
    };
    const dfs = (index: number): boolean => {
        if (index === variables.length) return true;
        const v = variables[index] as string;
        for (const value of domains[v] ?? []) {
            if (!ok(v, value)) continue;
            assignment[v] = value;
            if (dfs(index + 1)) return true;
            delete assignment[v];
        }
        return false;
    };
    return dfs(0) ? { ...assignment } : null;
}

function isForest(
    variables: string[],
    constraints: CutsetConstraint[],
    removed: Set<string>,
): boolean {
    const parent = new Map<string, string>();
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) root = parent.get(root) as string;
        return root;
    };
    for (const v of variables) if (!removed.has(v)) parent.set(v, v);
    for (const c of constraints) {
        if (removed.has(c.a) || removed.has(c.b)) continue;
        const ra = find(c.a);
        const rb = find(c.b);
        if (ra === rb) return false;
        parent.set(ra, rb);
    }
    return true;
}

describe("Cycle Cutset Conditioning", () => {
    it("returns a valid solution and a cutset whose removal leaves a forest", () => {
        const rand = lcg(8675309);
        for (let trial = 0; trial < 30; trial += 1) {
            const n = 3 + (rand() % 4);
            const variables = Array.from({ length: n }, (_, i) => `V${i}`);
            const domains: Record<string, number[]> = {};
            for (const v of variables) domains[v] = [1, 2, 3];
            const constraints: CutsetConstraint[] = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 2 === 0) continue;
                    const allowed: Array<[number, number]> = [];
                    for (let x = 1; x <= 3; x += 1) {
                        for (let y = 1; y <= 3; y += 1) if (x !== y) allowed.push([x, y]);
                    }
                    constraints.push({
                        a: variables[i] as string,
                        b: variables[j] as string,
                        allowed,
                    });
                }
            }
            const expected = bruteForce(variables, domains, constraints);
            const result = cycleCutsetSolve(variables, domains, constraints);
            expect(result.solution === null).toBe(expected === null);
            expect(isForest(variables, constraints, new Set(result.cutset))).toBe(true);
            if (result.solution) {
                for (const c of constraints) {
                    const x = result.solution[c.a] as number;
                    const y = result.solution[c.b] as number;
                    expect(c.allowed.some(([p, q]) => p === x && q === y)).toBe(true);
                }
            }
            expect(findCycleCutset(variables, constraints).length).toBe(result.cutset.length);
        }
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(cycleCutset.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = cycleCutset.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        expect(framesFor(cycleCutset.defaultInput)).toEqual(framesFor(cycleCutset.defaultInput));
    });
});
