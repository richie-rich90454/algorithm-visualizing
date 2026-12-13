/**
 * retiming-optimal-clock-period.test.ts - Exhaustive retiming oracle over a
 * small range of register shifts, critical cycle ratio, frame shape,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./retiming-optimal-clock-period";

interface CircuitEdge {
    from: string;
    to: string;
    registers: number;
}

interface CircuitTask {
    vertices: string[];
    delays: Record<string, number>;
    edges: CircuitEdge[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

const task = mod.defaultInput as CircuitTask;

function periodFor(shifts: number[]): number {
    const index = new Map(task.vertices.map((name, i) => [name, i]));
    const n = task.vertices.length;
    const delay = task.vertices.map((name) => task.delays[name] ?? 1);
    const edges = task.edges.map((edge) => ({
        from: index.get(edge.from)!,
        to: index.get(edge.to)!,
        registers: edge.registers + (shifts[index.get(edge.to)!] ?? 0) - (shifts[index.get(edge.from)!] ?? 0),
    }));
    if (edges.some((edge) => edge.registers < 0)) return Infinity;

    const adj = new Map<number, number[]>();
    for (let i = 0; i < n; i += 1) adj.set(i, []);
    for (const edge of edges) {
        if (edge.registers === 0) adj.get(edge.from)?.push(edge.to);
    }

    const indegree = new Array<number>(n).fill(0);
    for (const targets of adj.values()) for (const v of targets) indegree[v] = (indegree[v] ?? 0) + 1;
    const queue: number[] = [];
    for (let i = 0; i < n; i += 1) if ((indegree[i] ?? 0) === 0) queue.push(i);
    const order: number[] = [];
    while (queue.length > 0) {
        const u = queue.shift()!;
        order.push(u);
        for (const v of adj.get(u) ?? []) {
            indegree[v] = (indegree[v] ?? 0) - 1;
            if ((indegree[v] ?? 0) === 0) queue.push(v);
        }
    }
    if (order.length < n) return Infinity;

    const dist = delay.slice();
    for (const u of order) {
        for (const v of adj.get(u) ?? []) {
            dist[v] = Math.max(dist[v] ?? 0, (dist[u] ?? 0) + (delay[v] ?? 0));
        }
    }
    return Math.max(...dist);
}

describe("RetimingOptimalClockPeriod", () => {
    it("matches exhaustive register-shift enumeration", () => {
        const n = task.vertices.length;
        const range = 4;
        let best = Infinity;
        const total = (2 * range + 1) ** n;
        for (let code = 0; code < total; code += 1) {
            let rest = code;
            const shifts: number[] = [];
            for (let i = 0; i < n; i += 1) {
                shifts.push((rest % (2 * range + 1)) - range);
                rest = Math.floor(rest / (2 * range + 1));
            }
            best = Math.min(best, periodFor(shifts));
        }
        const frames = collect(task);
        const last = frames[frames.length - 1]!;
        expect(Number(last.meta["optimalPeriod"])).toBeCloseTo(best, 9);
    });

    it("identifies the critical cycle ratio", () => {
        const frames = collect(task);
        const ratioFrame = frames.find((f) => f.meta["cycleDelay"] !== undefined)!;
        expect(Number(ratioFrame.meta["cycleDelay"])).toBe(5);
        expect(Number(ratioFrame.meta["cycleRegisters"])).toBe(1);
        expect(Number(ratioFrame.meta["ratio"])).toBeCloseTo(5, 9);
        const last = frames[frames.length - 1]!;
        expect(Number(last.meta["optimalPeriod"])).toBeCloseTo(5, 9);
    });

    it("reports an infinite period for a zero-register cycle", () => {
        const frames = collect({
            vertices: ["A", "B"],
            delays: { A: 1, B: 1 },
            edges: [
                { from: "A", to: "B", registers: 0 },
                { from: "B", to: "A", registers: 0 },
            ],
        });
        const last = frames[frames.length - 1]!;
        expect(last.meta["optimalPeriod"]).toBeNull();
        for (const entity of last.entities) {
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        }
    });

    it("emits well-formed graph frames with every code line used", () => {
        const frames = collect(task);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(task)).toEqual(collect(task));
    });
});
