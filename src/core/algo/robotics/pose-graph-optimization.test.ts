/**
 * pose-graph-optimization.test.ts - Ground-truth recovery, independent cost,
 * numerical stationarity, monotone descent, frame shape, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pose-graph-optimization";

interface Pose {
    x: number;
    y: number;
    theta: number;
}

interface Edge {
    from: number;
    to: number;
    dx: number;
    dy: number;
    dtheta: number;
    weight: number;
}

interface Graph {
    poses: Pose[];
    edges: Edge[];
    iterations: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function wrap(angle: number): number {
    let a = angle;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
}

function edgeCost(poses: Pose[], edge: Edge): number {
    const pi = poses[edge.from]!;
    const pj = poses[edge.to]!;
    const c = Math.cos(pi.theta);
    const s = Math.sin(pi.theta);
    const dx = pj.x - pi.x;
    const dy = pj.y - pi.y;
    const ex = c * dx + s * dy - edge.dx;
    const ey = -s * dx + c * dy - edge.dy;
    const et = wrap(pj.theta - pi.theta - edge.dtheta);
    return edge.weight * (ex * ex + ey * ey + et * et);
}

function cost(poses: Pose[], edges: Edge[]): number {
    return edges.reduce((sum, edge) => sum + edgeCost(poses, edge), 0);
}

function measurement(from: Pose, to: Pose, weight: number, i: number, j: number): Edge {
    const c = Math.cos(from.theta);
    const s = Math.sin(from.theta);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    return {
        from: i,
        to: j,
        dx: c * dx + s * dy,
        dy: -s * dx + c * dy,
        dtheta: wrap(to.theta - from.theta),
        weight,
    };
}

function shapes(frames: VisualFrame[]): Set<number> {
    const code = mod.pseudocode ?? [];
    expect(code.length).toBeGreaterThanOrEqual(5);
    expect(code.length).toBeLessThanOrEqual(12);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(true);
        expect(frame.codeLineNumber).toBeTypeOf("number");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    return used;
}

const truth: Pose[] = [
    { x: 100, y: 300, theta: 0 },
    { x: 200, y: 300, theta: 0 },
    { x: 300, y: 300, theta: 0 },
    { x: 300, y: 200, theta: 0 },
    { x: 200, y: 200, theta: 0 },
    { x: 100, y: 200, theta: 0 },
];

const offsets: Pose[] = [
    { x: 0, y: 0, theta: 0 },
    { x: 9, y: -7, theta: 0.1 },
    { x: -8, y: 8, theta: -0.12 },
    { x: 7, y: 9, theta: 0.09 },
    { x: -9, y: -6, theta: -0.1 },
    { x: 6, y: -8, theta: 0.11 },
];

function graph(): Graph {
    const edges: Edge[] = [];
    for (let i = 0; i + 1 < truth.length; i += 1) {
        edges.push(measurement(truth[i]!, truth[i + 1]!, 1, i, i + 1));
    }
    edges.push(measurement(truth[truth.length - 1]!, truth[0]!, 2, truth.length - 1, 0));
    return {
        poses: truth.map((p, i) => ({
            x: p.x + offsets[i]!.x,
            y: p.y + offsets[i]!.y,
            theta: p.theta + offsets[i]!.theta,
        })),
        edges,
        iterations: 20,
    };
}

describe("Pose Graph Optimization", () => {
    it("recovers the true poses from a loop with exact measurements", () => {
        const g = graph();
        const frames = collect(g);
        const last = frames[frames.length - 1]!;
        const poses = last.meta["poses"] as number[][];
        for (let i = 0; i < truth.length; i += 1) {
            if (i === 0) {
                expect(poses[0]![0]).toBeCloseTo(g.poses[0]!.x, 6);
                expect(poses[0]![1]).toBeCloseTo(g.poses[0]!.y, 6);
                continue;
            }
            expect(poses[i]![0]!).toBeCloseTo(truth[i]!.x, 0);
            expect(poses[i]![1]!).toBeCloseTo(truth[i]!.y, 0);
            expect(Math.abs(poses[i]![2]!)).toBeLessThan(0.05);
        }
    });

    it("reports a cost that matches an independent evaluation", () => {
        const g = graph();
        const frames = collect(g);
        const last = frames[frames.length - 1]!;
        const poses = (last.meta["poses"] as number[][]).map(([x, y, theta]) => ({
            x: x!,
            y: y!,
            theta: theta!,
        }));
        expect(last.meta["finalCost"] as number).toBeCloseTo(cost(poses, g.edges), 9);
        expect(last.meta["finalCost"] as number).toBeLessThan(cost(g.poses, g.edges));
    });

    it("is stationary: the numerical gradient of the cost is near zero", () => {
        const g = graph();
        const frames = collect(g);
        const last = frames[frames.length - 1]!;
        const poses = (last.meta["poses"] as number[][]).map(([x, y, theta]) => ({
            x: x!,
            y: y!,
            theta: theta!,
        }));
        const eps = 1e-5;
        let norm = 0;
        for (let i = 1; i < poses.length; i += 1) {
            for (const key of ["x", "y", "theta"] as const) {
                const plus = poses.map((p) => ({ ...p }));
                const minus = poses.map((p) => ({ ...p }));
                const pp = plus[i]!;
                const pm = minus[i]!;
                if (key === "x") {
                    pp.x += eps;
                    pm.x -= eps;
                } else if (key === "y") {
                    pp.y += eps;
                    pm.y -= eps;
                } else {
                    pp.theta += eps;
                    pm.theta -= eps;
                }
                const grad = (cost(plus, g.edges) - cost(minus, g.edges)) / (2 * eps);
                norm += grad * grad;
            }
        }
        expect(Math.sqrt(norm)).toBeLessThan(1e-2);
    });

    it("never increases the cost on accepted updates", () => {
        const frames = collect();
        const accepted = frames.filter((f) => f.codeLineNumber === 4);
        expect(accepted.length).toBeGreaterThan(0);
        let previous = Infinity;
        for (const frame of accepted) {
            const value = frame.meta["cost"] as number;
            expect(value).toBeLessThanOrEqual(previous + 1e-9);
            previous = value;
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const used = shapes(collect());
        const code = mod.pseudocode ?? [];
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
