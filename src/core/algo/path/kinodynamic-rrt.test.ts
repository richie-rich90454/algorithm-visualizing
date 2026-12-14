/**
 * kinodynamic-rrt.test.ts – Tree-validity oracle, frame shape, termination,
 * and determinism checks.
 */

import { describe, expect, it } from "vitest";
import kinoRrt from "./kinodynamic-rrt";

interface Scene {
    dt: number;
    maxSpeed: number;
    goal: { x: number; y: number; radius: number };
    obstacles: Array<{ x: number; y: number; r: number }>;
    bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

interface TreeRow {
    index: number;
    parent: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    ax: number;
    ay: number;
}

function collect(input: unknown) {
    return [...kinoRrt.run(input)];
}

function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    if (lengthSq === 0) {
        return Math.hypot(px - ax, py - ay);
    }
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

describe("KinodynamicRRT", () => {
    const scene = kinoRrt.defaultInput as Scene;

    it("grows a tree whose edges obey the dynamics and avoid obstacles", () => {
        const last = collect(kinoRrt.defaultInput).at(-1);
        const tree = (last?.meta.tree ?? []) as unknown as TreeRow[];
        expect(tree.length).toBeGreaterThan(1);
        for (const row of tree) {
            if (row.parent < 0) {
                continue;
            }
            const parent = tree[row.parent] as TreeRow;
            expect(parent).toBeDefined();
            expect(row.parent).toBeLessThan(row.index);
            const vx = Math.max(-scene.maxSpeed, Math.min(scene.maxSpeed, parent.vx + row.ax * scene.dt));
            const vy = Math.max(-scene.maxSpeed, Math.min(scene.maxSpeed, parent.vy + row.ay * scene.dt));
            expect(row.vx).toBeCloseTo(vx, 5);
            expect(row.vy).toBeCloseTo(vy, 5);
            expect(row.x).toBeCloseTo(parent.x + vx * scene.dt, 5);
            expect(row.y).toBeCloseTo(parent.y + vy * scene.dt, 5);
            for (const obstacle of scene.obstacles) {
                expect(segmentDistance(obstacle.x, obstacle.y, parent.x, parent.y, row.x, row.y)).toBeGreaterThan(
                    obstacle.r - 1e-5,
                );
            }
            expect(row.x).toBeGreaterThanOrEqual(scene.bounds.minX - 1e-6);
            expect(row.x).toBeLessThanOrEqual(scene.bounds.maxX + 1e-6);
            expect(row.y).toBeGreaterThanOrEqual(scene.bounds.minY - 1e-6);
            expect(row.y).toBeLessThanOrEqual(scene.bounds.maxY + 1e-6);
        }
    });

    it("reaches the goal and returns a parent-linked path", () => {
        const last = collect(kinoRrt.defaultInput).at(-1);
        expect(last?.meta.reached).toBe(true);
        const tree = (last?.meta.tree ?? []) as unknown as TreeRow[];
        const path = String(last?.meta.path ?? "")
            .split("-")
            .map(Number);
        expect(path[0]).toBe(0);
        for (let i = 1; i < path.length; i += 1) {
            expect(tree[path[i] as number]?.parent).toBe(path[i - 1]);
        }
        const end = tree[path[path.length - 1] as number] as TreeRow;
        expect(Math.hypot(end.x - scene.goal.x, end.y - scene.goal.y)).toBeLessThanOrEqual(
            scene.goal.radius + 1e-6,
        );
    });

    it("emits well-formed frames that cover the pseudocode", () => {
        const frames = collect(kinoRrt.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lineCount = kinoRrt.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(kinoRrt.defaultInput);
        const second = collect(kinoRrt.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.at(-1)?.description).toContain("Done");
    });
});
