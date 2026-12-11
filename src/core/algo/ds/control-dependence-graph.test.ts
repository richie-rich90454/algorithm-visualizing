/**
 * control-dependence-graph.test.ts – CDG tests.
 *
 * The oracle avoids the module's fixed-point intersection. It decides
 * postdominance by reachability with a node deleted, and derives control
 * dependence straight from the definition by searching for an escaping path.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./control-dependence-graph";

const input = mod.defaultInput as { edges: Array<[number, number]>; exit: number };
const nodeCount = Math.max(...input.edges.flat()) + 1;
const succ: number[][] = Array.from({ length: nodeCount }, () => []);
for (const [a, b] of input.edges) {
    succ[a]?.push(b);
}

function reachesExit(start: number, removed: number): boolean {
    const stack = [start];
    const seen = new Set<number>([start]);
    while (stack.length > 0) {
        const node = stack.pop() ?? 0;
        if (node === input.exit) {
            return true;
        }
        for (const next of succ[node] ?? []) {
            if (next === removed || seen.has(next)) {
                continue;
            }
            seen.add(next);
            stack.push(next);
        }
    }
    return false;
}

function postdominates(b: number, a: number): boolean {
    return a === b || !reachesExit(a, b);
}

function controlledBy(y: number, x: number): boolean {
    if (y === x || postdominates(y, x)) {
        return false;
    }
    const stack = [x];
    const seen = new Set<number>();
    while (stack.length > 0) {
        const node = stack.pop() ?? 0;
        for (const next of succ[node] ?? []) {
            if (next === y) {
                return true;
            }
            if (!postdominates(y, next) || seen.has(next)) {
                continue;
            }
            seen.add(next);
            stack.push(next);
        }
    }
    return false;
}

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("Control Dependence Graph", () => {
    it("computes the true postdominator set of every node", () => {
        const frames = drain().filter((frame) => typeof frame.meta.postdom === "string");
        expect(frames.length).toBe(nodeCount);
        for (const frame of frames) {
            const node = Number(frame.meta.node);
            const expected = Array.from({ length: nodeCount }, (_, b) => b)
                .filter((b) => postdominates(b, node))
                .sort((a, b) => a - b)
                .join(",");
            expect(frame.meta.postdom).toBe(expected);
        }
    });

    it("derives exactly the control dependence edges of the definition", () => {
        const expected: string[] = [];
        for (let x = 0; x < nodeCount; x += 1) {
            for (let y = 0; y < nodeCount; y += 1) {
                if (controlledBy(y, x)) {
                    expected.push(`${x}->${y}`);
                }
            }
        }
        expected.sort();
        const frames = drain();
        const final = frames[frames.length - 1];
        expect(final?.meta.cdEdges).toEqual(expected);
        expect(expected).toEqual(["1->2", "1->3"]);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });

    it("terminates after a finite number of frames", () => {
        const generator = mod.run(mod.defaultInput);
        let steps = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(steps);
            steps += 1;
        }
        expect(steps).toBeGreaterThan(0);
    });
});
