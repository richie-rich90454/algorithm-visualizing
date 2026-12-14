/**
 * bit-star.test.ts - Independent Dijkstra oracle on the sampled geometric
 * graph, path validity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bit-star";

type Pt = { x: number; y: number };

function build(input: {
    points: Array<[number, number]>;
    start: [number, number];
    goal: [number, number];
    radius: number;
}): { pts: Pt[]; radius: number; start: number; goal: number } {
    const pts: Pt[] = [
        ...input.points.map(([x, y]) => ({ x, y })),
        { x: input.start[0], y: input.start[1] },
        { x: input.goal[0], y: input.goal[1] },
    ];
    return { pts, radius: input.radius, start: input.points.length, goal: input.points.length + 1 };
}

/** Independent Dijkstra over the complete radius graph. */
function oracle(input: {
    points: Array<[number, number]>;
    start: [number, number];
    goal: [number, number];
    radius: number;
}): number {
    const { pts, radius, start, goal } = build(input);
    const dist = pts.map(() => Infinity);
    dist[start] = 0;
    const done = new Set<number>();
    while (done.size < pts.length) {
        let best = -1;
        for (let i = 0; i < pts.length; i += 1) {
            if (!done.has(i) && (best === -1 || dist[i]! < dist[best]!)) {
                best = i;
            }
        }
        if (best === -1 || !Number.isFinite(dist[best])) {
            break;
        }
        done.add(best);
        for (let j = 0; j < pts.length; j += 1) {
            if (done.has(j)) {
                continue;
            }
            const w = Math.hypot(pts[best]!.x - pts[j]!.x, pts[best]!.y - pts[j]!.y);
            if (w <= radius && dist[best]! + w < dist[j]!) {
                dist[j] = dist[best]! + w;
            }
        }
    }
    return dist[goal] ?? Infinity;
}

describe("BIT*", () => {
    const input = mod.defaultInput as {
        points: Array<[number, number]>;
        start: [number, number];
        goal: [number, number];
        radius: number;
    };

    it("matches the exact shortest path in the sampled graph", () => {
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1]!;
        const expected = oracle(input);
        expect(last.meta["solution"] as number).toBeCloseTo(expected, 6);
    });

    it("returns a valid path whose hops respect the radius", () => {
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1]!;
        const { pts, radius, start, goal } = build(input);
        const path = String(last.meta["path"] ?? "")
            .split("→")
            .filter(Boolean)
            .map(Number);
        expect(path[0]).toBe(start);
        expect(path[path.length - 1]).toBe(goal);
        let cost = 0;
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = pts[path[i]!]!;
            const b = pts[path[i + 1]!]!;
            const hop = Math.hypot(a.x - b.x, a.y - b.y);
            expect(hop).toBeLessThanOrEqual(radius + 1e-9);
            cost += hop;
        }
        expect(cost).toBeCloseTo(last.meta["solution"] as number, 6);
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
