/**
 * hierarchical-risk-parity.test.ts - Independent HRP oracle, weight-sum and
 * positivity, inverse-variance agreement for two assets, frame shape, line
 * coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hierarchical-risk-parity";
import type { VisualFrame } from "@/types";

interface Input {
    covariance: number[][];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent HRP: correlation distance, single linkage, tree order, bisection. */
function oracle(covariance: number[][]): number[] {
    const n = covariance.length;
    const vol = (i: number): number => Math.sqrt(Math.max(1e-12, covariance[i]?.[i] ?? 0));
    const distance = Array.from({ length: n }, (_row, i) =>
        Array.from({ length: n }, (_col, j) => {
            const rho = Math.max(-1, Math.min(1, (covariance[i]?.[j] ?? 0) / (vol(i) * vol(j))));
            return Math.sqrt(Math.max(0, (1 - rho) / 2));
        }),
    );

    let groups: number[][] = Array.from({ length: n }, (_entry, i) => [i]);
    const join: Array<[number[], number[]]> = [];
    while (groups.length > 1) {
        let bi = 0;
        let bj = 1;
        let best = Infinity;
        for (let a = 0; a < groups.length; a += 1) {
            for (let b = a + 1; b < groups.length; b += 1) {
                let link = Infinity;
                for (const i of groups[a]!) for (const j of groups[b]!) link = Math.min(link, distance[i]![j]!);
                if (link < best - 1e-12) {
                    best = link;
                    bi = a;
                    bj = b;
                }
            }
        }
        const left = groups[bi]!;
        const right = groups[bj]!;
        join.push([left, right]);
        groups = groups.filter((_group, index) => index !== bi && index !== bj);
        groups.push([...left, ...right]);
    }

    const order: number[] = [];
    // Walk the merge tree in reverse: the last merge contains everyone.
    const finalMembers = Array.from({ length: n }, (_entry, i) => i);
    const walkTree = (members: number[]): void => {
        if (members.length === 1) {
            order.push(members[0]!);
            return;
        }
        const pair = join.find(
            (candidate) =>
                candidate[0].length + candidate[1].length === members.length &&
                [...candidate[0], ...candidate[1]].every((value) => members.includes(value)),
        );
        if (!pair) {
            members.forEach((value) => order.push(value));
            return;
        }
        walkTree(pair[0]);
        walkTree(pair[1]);
    };
    walkTree(finalMembers);

    const weights = new Array<number>(n).fill(0);
    const inverseVariance = (members: number[]): number[] => {
        const inverse = members.map((i) => 1 / (covariance[i]?.[i] ?? 1));
        const total = inverse.reduce((sum, value) => sum + value, 0);
        return inverse.map((value) => value / total);
    };
    const variance = (members: number[], w: number[]): number => {
        let total = 0;
        members.forEach((i, a) => {
            members.forEach((j, b) => {
                total += w[a]! * w[b]! * (covariance[i]?.[j] ?? 0);
            });
        });
        return total;
    };
    const split = (members: number[], scale: number): void => {
        if (members.length === 1) {
            weights[members[0]!] = scale;
            return;
        }
        const middle = Math.floor(members.length / 2);
        const left = members.slice(0, middle);
        const right = members.slice(middle);
        const vLeft = variance(left, inverseVariance(left));
        const vRight = variance(right, inverseVariance(right));
        const alpha = vLeft + vRight > 0 ? 1 - vLeft / (vLeft + vRight) : 0.5;
        split(left, scale * alpha);
        split(right, scale * (1 - alpha));
    };
    split(order, 1);
    return weights;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.entities.filter((entity) => entity.metadata["kind"] === "asset")).toHaveLength(n);
        seen.add(frame.codeLineNumber as number);
    });
    expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i));
}

describe("Hierarchical Risk Parity", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent HRP oracle", () => {
        const expected = oracle(input.covariance);
        const weights = collect().at(-1)!.meta["weights"] as number[];
        expect(weights).toHaveLength(expected.length);
        expected.forEach((value, i) => expect(weights[i]).toBeCloseTo(value, 4));
    });

    it("produces a long-only portfolio that sums to one", () => {
        const weights = collect().at(-1)!.meta["weights"] as number[];
        expect(weights.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 5);
        for (const value of weights) expect(value).toBeGreaterThan(0);
    });

    it("agrees with inverse variance for two uncorrelated assets", () => {
        const weights = collect({ covariance: [[0.01, 0], [0, 0.04]] }).at(-1)!.meta["weights"] as number[];
        expect(weights[0]).toBeCloseTo(0.8, 5);
        expect(weights[1]).toBeCloseTo(0.2, 5);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect(), input.covariance.length);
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
