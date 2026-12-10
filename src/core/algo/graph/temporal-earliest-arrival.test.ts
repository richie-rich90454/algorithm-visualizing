/**
 * temporal-earliest-arrival.test.ts – Earliest arrival compared with exhaustive
 * time-respecting path search on small temporal graphs, plus frame shape,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./temporal-earliest-arrival";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

/** Independent oracle: depth-first search over strictly increasing edge times. */
function bruteArrival(
    edges: Array<[string, string, number]>,
    source: string,
    target: string,
    startTime: number,
): number {
    let best = Number.POSITIVE_INFINITY;
    const visit = (u: string, time: number): void => {
        if (u === target) best = Math.min(best, time);
        for (const [a, b, t] of edges) {
            if (a === u && t > time) visit(b, t);
        }
    };
    visit(source, startTime);
    return best;
}

describe("Temporal Earliest Arrival", () => {
    it("matches brute force on random small temporal graphs", () => {
        let seed = 73129;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 14; trial += 1) {
            const n = 3 + (rand() % 2);
            const names = Array.from({ length: n }, (_, i) => `v${i}`);
            const edges: Array<[string, string, number]> = [];
            for (let i = 0; i < 5; i += 1) {
                const u = names[rand() % n] as string;
                const v = names[rand() % n] as string;
                if (u === v) continue;
                edges.push([u, v, 1 + (rand() % 5)]);
            }
            const source = names[0] as string;
            const target = names[n - 1] as string;
            const frames = collect({ edges, source, target, startTime: 0 });
            checkFrames(frames);
            const final = frames[frames.length - 1];
            const expected = bruteArrival(edges, source, target, 0);
            expect(final?.meta.targetArrival).toBe(
                expected === Number.POSITIVE_INFINITY ? -1 : expected,
            );
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(20000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
