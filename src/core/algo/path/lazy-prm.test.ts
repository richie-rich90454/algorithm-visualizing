/**
 * lazy-prm.test.ts - Validates the returned path and its optimality in the roadmap.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import lazyPrm from "./lazy-prm";

type Rect = [number, number, number, number];

const OBSTACLES = (lazyPrm.defaultInput as { obstacles: Rect[] }).obstacles;

/** Independent dense-sampling collision test. */
function segmentHitsObstacle(ax: number, ay: number, bx: number, by: number): boolean {
    const steps = 500;
    for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const x = ax + (bx - ax) * t;
        const y = ay + (by - ay) * t;
        for (const [rx, ry, rw, rh] of OBSTACLES) {
            if (x >= rx - 1e-9 && x <= rx + rw + 1e-9 && y >= ry - 1e-9 && y <= ry + rh + 1e-9) {
                return true;
            }
        }
    }
    return false;
}

function allFrames(): VisualFrame[] {
    return [...lazyPrm.run(lazyPrm.defaultInput)];
}

describe("Lazy Probabilistic Roadmap", () => {
    it("returns a valid path whose cost matches an independent roadmap oracle", () => {
        const frames = allFrames();
        const last = frames[frames.length - 1]!;
        expect(last.meta["success"]).toBe(true);
        const path = last.meta["path"] as number[];
        const cost = last.meta["pathCost"] as number;
        const roadmap = last.meta["roadmap"] as string[];
        const coordinates = last.meta["coordinates"] as string[];

        const coord = new Map<number, [number, number]>();
        for (const entry of coordinates) {
            const [id, x, y] = entry.split(":").map(Number);
            coord.set(id as number, [x as number, y as number]);
        }
        const edgeSet = new Set(roadmap);
        expect(path[0]).toBe(0);
        expect(path[path.length - 1]).toBe(1);

        let length = 0;
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = path[i] as number;
            const b = path[i + 1] as number;
            expect(edgeSet.has(`${a}-${b}`) || edgeSet.has(`${b}-${a}`)).toBe(true);
            const [ax, ay] = coord.get(a) as [number, number];
            const [bx, by] = coord.get(b) as [number, number];
            expect(segmentHitsObstacle(ax, ay, bx, by)).toBe(false);
            length += Math.hypot(ax - bx, ay - by);
        }
        expect(length).toBeCloseTo(cost, 3);

        // Bellman-Ford over the final roadmap is an oracle for the shortest cost.
        const size = Math.max(...coord.keys()) + 1;
        const dist = new Array<number>(size).fill(Infinity);
        dist[0] = 0;
        for (let pass = 0; pass < size - 1; pass += 1) {
            for (const entry of roadmap) {
                const [a, b] = entry.split("-").map(Number) as [number, number];
                const [ax, ay] = coord.get(a) as [number, number];
                const [bx, by] = coord.get(b) as [number, number];
                const w = Math.hypot(ax - bx, ay - by);
                if ((dist[a] as number) + w < (dist[b] as number))
                    dist[b] = (dist[a] as number) + w;
                if ((dist[b] as number) + w < (dist[a] as number))
                    dist[a] = (dist[b] as number) + w;
            }
        }
        expect(dist[1] as number).toBeCloseTo(cost, 3);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = allFrames();
        const lineCount = (lazyPrm.pseudocode ?? []).length;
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
        for (const _ of lazyPrm.run(lazyPrm.defaultInput)) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(5000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(allFrames())).toBe(JSON.stringify(allFrames()));
    });
});
