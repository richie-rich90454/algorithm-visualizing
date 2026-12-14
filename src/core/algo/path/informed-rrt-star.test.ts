/**
 * informed-rrt-star.test.ts - Validates the path and bounds it by an exact oracle.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import informedRrtStar from "./informed-rrt-star";

type Rect = [number, number, number, number];

const INPUT = informedRrtStar.defaultInput as {
    start: [number, number];
    goal: [number, number];
    obstacles: Rect[];
};

function hits(ax: number, ay: number, bx: number, by: number): boolean {
    const steps = 400;
    for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const x = ax + (bx - ax) * t;
        const y = ay + (by - ay) * t;
        for (const [rx, ry, rw, rh] of INPUT.obstacles) {
            if (
                x > rx + 1e-9 &&
                x < rx + rw - 1e-9 &&
                y > ry + 1e-9 &&
                y < ry + rh - 1e-9
            ) {
                return true;
            }
        }
    }
    return false;
}

/**
 * Exact shortest path by building the visibility graph on start, goal, and
 * rectangle corners, then running Dijkstra. This is independent of the module.
 */
function exactOracle(): number {
    const points: Array<[number, number]> = [INPUT.start, INPUT.goal];
    for (const [rx, ry, rw, rh] of INPUT.obstacles) {
        points.push([rx, ry], [rx + rw, ry], [rx, ry + rh], [rx + rw, ry + rh]);
    }
    const dist = points.map(() => Infinity);
    const done = points.map(() => false);
    dist[0] = 0;
    for (let round = 0; round < points.length; round += 1) {
        let u = -1;
        for (let i = 0; i < points.length; i += 1) {
            if (!done[i] && (u === -1 || (dist[i] ?? Infinity) < (dist[u] ?? Infinity))) u = i;
        }
        if (u === -1 || (dist[u] ?? Infinity) === Infinity) break;
        done[u] = true;
        const [ux, uy] = points[u] as [number, number];
        for (let v = 0; v < points.length; v += 1) {
            if (v === u || done[v]) continue;
            const [vx, vy] = points[v] as [number, number];
            if (hits(ux, uy, vx, vy)) continue;
            const candidate = (dist[u] as number) + Math.hypot(vx - ux, vy - uy);
            if (candidate < (dist[v] ?? Infinity)) dist[v] = candidate;
        }
    }
    return dist[1] as number;
}

function allFrames(): VisualFrame[] {
    return [...informedRrtStar.run(informedRrtStar.defaultInput)];
}

describe("Informed RRT*", () => {
    it("returns a valid path within the exact optimality bounds", () => {
        const frames = allFrames();
        const last = frames[frames.length - 1]!;
        const path = last.meta["path"] as number[];
        const cost = last.meta["pathCost"] as number;
        const optimum = exactOracle();
        expect(Number.isFinite(optimum)).toBe(true);
        expect(cost).toBeGreaterThanOrEqual(optimum - 1e-6);
        expect(cost).toBeLessThanOrEqual(optimum * 1.2);

        const position = new Map<number, [number, number]>();
        for (const entity of last.entities) {
            if (entity.id.startsWith("tree-")) {
                position.set(Number(entity.id.slice(5)), [entity.x, entity.y]);
            }
        }
        const edgeSet = new Set(last.edges.map((edge) => `${edge.sourceId}|${edge.targetId}`));
        expect(path[0]).toBe(0);
        let length = 0;
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = path[i] as number;
            const b = path[i + 1] as number;
            const pa = position.get(a) as [number, number];
            const pb = position.get(b) as [number, number];
            expect(edgeSet.has(`tree-${a}|tree-${b}`) || edgeSet.has(`tree-${b}|tree-${a}`)).toBe(true);
            expect(hits(pa[0], pa[1], pb[0], pb[1])).toBe(false);
            length += Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
        }
        const tail = position.get(path[path.length - 1] as number) as [number, number];
        length += Math.hypot(INPUT.goal[0] - tail[0], INPUT.goal[1] - tail[1]);
        expect(length).toBeCloseTo(cost, 3);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = allFrames();
        const lineCount = (informedRrtStar.pseudocode ?? []).length;
        const seen = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            seen.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(seen.has(line)).toBe(true);
    });

    it("terminates with a finite number of frames", () => {
        let count = 0;
        for (const _ of informedRrtStar.run(informedRrtStar.defaultInput)) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(5000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(allFrames())).toBe(JSON.stringify(allFrames()));
    });
});
