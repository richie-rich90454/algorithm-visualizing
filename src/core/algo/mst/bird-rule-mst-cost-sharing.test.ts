/**
 * bird-rule-mst-cost-sharing.test.ts – Core-stability oracle and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import birdRule from "./bird-rule-mst-cost-sharing";

type Edge = [string, string, number];
interface Task {
    vertices: string[];
    edges: Edge[];
    root: string;
}

const task = birdRule.defaultInput as Task;

/** Kruskal MST cost of the subgraph induced by the given vertex set. */
function mstCost(input: Task, allowed: Set<string>): number {
    const parent = new Map<string, string>([...allowed].map((v) => [v, v]));
    const find = (x: string): string => {
        let cursor = x;
        while (parent.get(cursor) !== cursor) {
            cursor = parent.get(cursor) as string;
        }
        return cursor;
    };
    const usable = input.edges
        .filter(([a, b]) => allowed.has(a) && allowed.has(b))
        .sort((x, y) => x[2] - y[2]);
    let total = 0;
    let used = 0;
    for (const [a, b, w] of usable) {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra, rb);
            total += w;
            used += 1;
        }
    }
    return used === allowed.size - 1 ? total : Infinity;
}

/** Drain the generator, failing loudly if it never stops. */
function drain(): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of birdRule.run(birdRule.defaultInput)) {
        frames.push(frame);
        if (frames.length > 5000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("BirdRuleMstCostSharing", () => {
    it("shares sum to the MST cost", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        const shares = final.meta.shares as Record<string, number>;
        const total = Object.values(shares).reduce((sum, value) => sum + value, 0);
        expect(total).toBe(mstCost(task, new Set(task.vertices)));
        expect(shares[task.root]).toBe(0);
    });

    it("is core stable: no coalition pays more than its stand-alone cost", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        const shares = final.meta.shares as Record<string, number>;
        const players = task.vertices.filter((v) => v !== task.root);
        for (let mask = 0; mask < 1 << players.length; mask += 1) {
            const coalition = players.filter((_, i) => (mask & (1 << i)) !== 0);
            const charge = coalition.reduce((sum, v) => sum + (shares[v] ?? 0), 0);
            const standAlone = mstCost(task, new Set([task.root, ...coalition]));
            expect(charge).toBeLessThanOrEqual(standAlone);
        }
    });

    it("emits well-formed graph frames with sequential step numbers", () => {
        const frames = drain();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(6);
        });
    });

    it("terminates and is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
