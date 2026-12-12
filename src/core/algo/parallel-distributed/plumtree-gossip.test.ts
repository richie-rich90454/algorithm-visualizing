/** plumtree-gossip.test.ts - Independent flood bound, delivery, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod, { simulatePlumtree } from "./plumtree-gossip";
import type { VisualFrame } from "@/types";

/** Plain BFS flooding over the same undirected graph, used only as a bound. */
function flood(neighbors: number[][]): { visited: number[]; sends: number } {
    const visited = new Set<number>([0]);
    const queue = [0];
    let sends = 0;
    while (queue.length > 0) {
        const u = queue.shift()!;
        for (const v of neighbors[u]!) {
            sends += 1;
            if (!visited.has(v)) {
                visited.add(v);
                queue.push(v);
            }
        }
    }
    return { visited: [...visited].sort((a, b) => a - b), sends };
}

function checkFrames(frames: VisualFrame[], nodes: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(nodes);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Plumtree gossip", () => {
    it("delivers to every peer with no more full sends than flooding", () => {
        const result = simulatePlumtree(6);
        expect(result.summary.allDelivered).toBe(true);
        expect(result.summary.deliveredNodes).toEqual([0, 1, 2, 3, 4, 5]);
        const reference = flood(result.neighbors);
        expect(reference.visited).toEqual([0, 1, 2, 3, 4, 5]);
        expect(result.summary.fullMessages).toBeLessThanOrEqual(reference.sends);
        expect(result.summary.lazyMessages).toBeGreaterThan(0);
    });

    it("keeps delivery monotone and prunes only after a duplicate", () => {
        const result = simulatePlumtree(6);
        let delivered = 0;
        const duplicateRounds: number[] = [];
        for (const step of result.steps) {
            expect(step.delivered).toBeGreaterThanOrEqual(delivered);
            delivered = step.delivered;
            if (step.kind === "duplicate") duplicateRounds.push(step.round);
            if (step.kind === "prune") {
                expect(duplicateRounds.some((round) => round <= step.round)).toBe(true);
            }
        }
        expect(result.summary.grafts).toBe(
            result.steps.filter((step) => step.kind === "graft").length,
        );
        expect(result.summary.prunes).toBe(
            result.steps.filter((step) => step.kind === "prune").length,
        );
    });

    it("is deterministic and produces well-formed frames", () => {
        const first = simulatePlumtree(6);
        const second = simulatePlumtree(6);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const frames = [...mod.run({ nodes: 6 })];
        checkFrames(frames, 6);
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["fullMessages"])).toBe(first.summary.fullMessages);
        expect(Number(final["grafts"])).toBe(first.summary.grafts);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
