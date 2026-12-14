/**
 * fmt-star.test.ts – Independent neighbor graph and Dijkstra oracle over the
 * samples reported by the module, plus path validity and frame checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./fmt-star";
import type { VisualFrame } from "@/types";

type Point = [number, number];

interface Task {
    width: number;
    height: number;
    obstacles: Array<[number, number]>;
    start: [number, number];
    goal: [number, number];
    samples: number;
    radius: number;
}

const input = mod.defaultInput as Task;
const frames = (): VisualFrame[] => [...mod.run(input)];

function clear(a: Point, b: Point, blocked: Set<string>): boolean {
    const steps = 500;
    for (let step = 0; step <= steps; step += 1) {
        const t = step / steps;
        const x = a[0] + (b[0] - a[0]) * t;
        const y = a[1] + (b[1] - a[1]) * t;
        if (blocked.has(`${Math.floor(x)},${Math.floor(y)}`)) {
            return false;
        }
    }
    return true;
}

describe("Fast Marching Tree (FMT*)", () => {
    const list = frames();
    const last = list[list.length - 1] as VisualFrame;

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("point");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("matches an independent Dijkstra on the reported samples", () => {
        const blocked = new Set(input.obstacles.map(([x, y]) => `${x},${y}`));
        const points: Point[] = String(last.meta.samplesText)
            .split(";")
            .filter(Boolean)
            .map((entry) => {
                const [x, y] = entry.split(",");
                return [Number(x), Number(y)];
            });
        const start = Number(last.meta.startIndex);
        const goal = Number(last.meta.goalIndex);
        const radius = Number(last.meta.radius);
        const n = points.length;
        const adjacency: number[][] = Array.from({ length: n }, () => []);
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                const a = points[i] as Point;
                const b = points[j] as Point;
                if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= radius && clear(a, b, blocked)) {
                    adjacency[i]?.push(j);
                    adjacency[j]?.push(i);
                }
            }
        }
        const dist = new Array<number>(n).fill(Infinity);
        dist[start] = 0;
        const used = new Array<boolean>(n).fill(false);
        for (let iter = 0; iter < n; iter += 1) {
            let u = -1;
            for (let i = 0; i < n; i += 1) {
                if (!used[i] && (u < 0 || (dist[i] as number) < (dist[u] as number))) {
                    u = i;
                }
            }
            if (u < 0 || !Number.isFinite(dist[u] as number)) {
                break;
            }
            used[u] = true;
            for (const v of adjacency[u] ?? []) {
                const candidate =
                    (dist[u] as number) +
                    Math.hypot(
                        (points[u] as Point)[0] - (points[v] as Point)[0],
                        (points[u] as Point)[1] - (points[v] as Point)[1],
                    );
                if (candidate < (dist[v] as number)) {
                    dist[v] = candidate;
                }
            }
        }
        expect(last.meta.found).toBe(true);
        expect(Number(last.meta.cost)).toBeCloseTo(dist[goal] as number, 3);
    });

    it("reports a collision-free path from S to G", () => {
        const blocked = new Set(input.obstacles.map(([x, y]) => `${x},${y}`));
        const points: Point[] = String(last.meta.samplesText)
            .split(";")
            .filter(Boolean)
            .map((entry) => {
                const [x, y] = entry.split(",");
                return [Number(x), Number(y)];
            });
        const path = String(last.meta.path)
            .split(",")
            .filter(Boolean)
            .map(Number);
        expect(path[0]).toBe(Number(last.meta.startIndex));
        expect(path[path.length - 1]).toBe(Number(last.meta.goalIndex));
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = points[path[i] as number] as Point;
            const b = points[path[i + 1] as number] as Point;
            expect(clear(a, b, blocked)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(list));
        expect(list.length).toBeGreaterThan(1);
    });
});
