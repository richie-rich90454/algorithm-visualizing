/**
 * minimum-linear-arrangement-dp.test.ts - Exhaustive permutation oracle,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minimum-linear-arrangement-dp";

type Adjacency = Record<string, string[]>;

function permutations(values: string[]): string[][] {
    if (values.length <= 1) {
        return [values];
    }
    const result: string[][] = [];
    for (let i = 0; i < values.length; i += 1) {
        const rest = [...values.slice(0, i), ...values.slice(i + 1)];
        for (const tail of permutations(rest)) {
            result.push([values[i]!, ...tail]);
        }
    }
    return result;
}

function arrangementCost(adjacency: Adjacency, order: string[]): number {
    const position = new Map(order.map((vertex, index) => [vertex, index] as const));
    const seen = new Set<string>();
    let cost = 0;
    for (const a of Object.keys(adjacency)) {
        for (const raw of adjacency[a] ?? []) {
            const b = String(raw);
            if (!position.has(b) || a === b) {
                continue;
            }
            const key = [a, b].sort().join("|");
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            cost += Math.abs((position.get(a) ?? 0) - (position.get(b) ?? 0));
        }
    }
    return cost;
}

function bruteForce(adjacency: Adjacency): number {
    let best = Number.POSITIVE_INFINITY;
    for (const order of permutations(Object.keys(adjacency).sort())) {
        best = Math.min(best, arrangementCost(adjacency, order));
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("Minimum Linear Arrangement (Subset DP)", () => {
    it("matches exhaustive permutation search", () => {
        const adjacency = (mod.defaultInput as { adjacency: Adjacency }).adjacency;
        const frames = [...mod.run({ adjacency })];
        const final = frames[frames.length - 1];
        const order = final?.meta["order"] as string[];
        expect([...order].sort()).toEqual(Object.keys(adjacency).sort());
        expect(final?.meta["cost"]).toBe(bruteForce(adjacency));
        expect(arrangementCost(adjacency, order)).toBe(final?.meta["cost"]);
    });

    it("handles a disconnected graph", () => {
        const adjacency = { A: ["B"], B: ["A"], C: ["D"], D: ["C"] };
        const frames = [...mod.run({ adjacency })];
        const final = frames[frames.length - 1];
        expect(final?.meta["cost"]).toBe(2);
    });

    it("emits well-formed deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(2000);
    });
});
