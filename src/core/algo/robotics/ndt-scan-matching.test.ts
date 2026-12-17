/**
 * ndt-scan-matching.test.ts - Independent Gaussian-field oracle, pose recovery
 * against a known ground truth, score improvement, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ndt-scan-matching";
import type { VisualFrame } from "@/types";

interface Vec {
    x: number;
    y: number;
}

interface Pose {
    x: number;
    y: number;
    theta: number;
}

interface Cell {
    mean: Vec;
    inv: [number, number, number];
    count: number;
}

const CELL_SIZE = 1;
const REGULARIZATION = 0.02;

function inverse(point: Vec, pose: Pose): Vec {
    const c = Math.cos(-pose.theta);
    const s = Math.sin(-pose.theta);
    const dx = point.x - pose.x;
    const dy = point.y - pose.y;
    return { x: c * dx - s * dy, y: s * dx + c * dy };
}

const truth: Pose = { x: 0.4, y: -0.2, theta: 0.1 };
const target: Array<[number, number]> = [];
for (let y = 0; y <= 3; y += 0.3) target.push([0, y]);
for (let x = 0.3; x <= 2.4; x += 0.3) target.push([x, 0]);
for (let t = 0; t <= 1; t += 0.1) target.push([1.0 + 1.2 * t, 1.8 + 0.9 * t]);
const source: Array<[number, number]> = target.map(([x, y]) => {
    const point = inverse({ x, y }, truth);
    return [point.x, point.y];
});

const input = { target, source, initialPose: [0, 0, 0], cellSize: CELL_SIZE };

function buildCells(): { cells: Map<string, Cell>; minX: number; minY: number } {
    const minX = Math.min(...target.map(([x]) => x));
    const minY = Math.min(...target.map(([, y]) => y));
    const groups = new Map<string, Vec[]>();
    for (const [x, y] of target) {
        const key = `${Math.floor((x - minX) / CELL_SIZE)},${Math.floor((y - minY) / CELL_SIZE)}`;
        const group = groups.get(key) ?? [];
        group.push({ x, y });
        groups.set(key, group);
    }
    const cells = new Map<string, Cell>();
    for (const [key, group] of groups) {
        const count = group.length;
        const mean = {
            x: group.reduce((sum, point) => sum + point.x, 0) / count,
            y: group.reduce((sum, point) => sum + point.y, 0) / count,
        };
        let cxx = 0;
        let cyy = 0;
        let cxy = 0;
        for (const point of group) {
            const dx = point.x - mean.x;
            const dy = point.y - mean.y;
            cxx += dx * dx;
            cyy += dy * dy;
            cxy += dx * dy;
        }
        cxx = cxx / count + REGULARIZATION;
        cyy = cyy / count + REGULARIZATION;
        cxy /= count;
        const det = cxx * cyy - cxy * cxy;
        cells.set(key, { mean, inv: [cyy / det, -cxy / det, cxx / det], count });
    }
    return { cells, minX, minY };
}

const field = buildCells();

function oracleScore(pose: Pose): number {
    let total = 0;
    const c = Math.cos(pose.theta);
    const s = Math.sin(pose.theta);
    for (const [x, y] of source) {
        const qx = c * x - s * y + pose.x;
        const qy = s * x + c * y + pose.y;
        const key = `${Math.floor((qx - field.minX) / CELL_SIZE)},${Math.floor((qy - field.minY) / CELL_SIZE)}`;
        const cell = field.cells.get(key);
        if (!cell) continue;
        const dx = qx - cell.mean.x;
        const dy = qy - cell.mean.y;
        total += Math.exp(
            -0.5 * (cell.inv[0] * dx * dx + 2 * cell.inv[1] * dx * dy + cell.inv[2] * dy * dy),
        );
    }
    return total;
}

function collect(value: unknown): VisualFrame[] {
    return [...mod.run(value)];
}

describe("NDT scan matching", () => {
    it("recovers a known pose from an offset source cloud", () => {
        const last = collect(input).at(-1)!;
        const pose = last.meta["finalPose"] as [number, number, number];
        expect(Math.hypot(pose[0] - truth.x, pose[1] - truth.y)).toBeLessThan(0.6);
        expect(Math.abs(pose[2] - truth.theta)).toBeLessThan(0.2);
    });

    it("matches an independent Gaussian-field score", () => {
        const last = collect(input).at(-1)!;
        const pose = last.meta["finalPose"] as [number, number, number];
        const expected = oracleScore({ x: pose[0], y: pose[1], theta: pose[2] });
        expect(last.meta["finalScore"] as number).toBeCloseTo(expected, 5);
    });

    it("never lowers the score", () => {
        const frames = collect(input);
        const initial = frames[0]!.meta["score"] as number;
        const last = frames.at(-1)!;
        expect(last.meta["score"] as number).toBeGreaterThanOrEqual(initial);
        expect(last.meta["score"] as number).toBeGreaterThan(initial);
    });

    it("emits well-formed point frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(target.length + source.length);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
