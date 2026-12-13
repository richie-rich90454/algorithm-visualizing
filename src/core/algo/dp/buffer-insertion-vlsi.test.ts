/**
 * buffer-insertion-vlsi.test.ts - Brute-force buffer-subset oracle, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./buffer-insertion-vlsi";

interface NodeSpec {
    id: string;
    kind: "source" | "internal" | "sink";
    capacitance?: number;
    required?: number;
}

interface EdgeSpec {
    parent: string;
    child: string;
    resistance: number;
    capacitance: number;
}

interface BufferSpec {
    inputCapacitance: number;
    outputResistance: number;
    intrinsicDelay: number;
}

interface Task {
    nodes: NodeSpec[];
    edges: EdgeSpec[];
    buffer: BufferSpec;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

const task = mod.defaultInput as Task;

function evaluate(subset: Set<string>): number {
    const specById = new Map(task.nodes.map((node) => [node.id, node]));
    const children = new Map<string, Array<{ id: string; edge: EdgeSpec }>>();
    for (const node of task.nodes) children.set(node.id, []);
    for (const edge of task.edges) children.get(edge.parent)?.push({ id: edge.child, edge });

    const memo = new Map<string, { C: number; Q: number }>();
    const solve = (id: string): { C: number; Q: number } => {
        const cached = memo.get(id);
        if (cached) return cached;
        const spec = specById.get(id)!;
        if (spec.kind === "sink") {
            const result = { C: spec.capacitance ?? 1, Q: spec.required ?? 0 };
            memo.set(id, result);
            return result;
        }
        let C = 0;
        let Q = Infinity;
        for (const child of children.get(id) ?? []) {
            const below = solve(child.id);
            C += below.C + child.edge.capacitance;
            Q = Math.min(Q, below.Q - child.edge.resistance * (child.edge.capacitance / 2 + below.C));
        }
        if (subset.has(id)) {
            Q -= task.buffer.intrinsicDelay + task.buffer.outputResistance * C;
            C = task.buffer.inputCapacitance;
        }
        const result = { C, Q };
        memo.set(id, result);
        return result;
    };

    const root = task.nodes.find((node) => node.kind === "source")?.id ?? task.nodes[0]!.id;
    return solve(root).Q;
}

describe("BufferInsertionVlsi", () => {
    it("matches exhaustive buffer-subset enumeration", () => {
        const internal = task.nodes.filter((node) => node.kind === "internal").map((node) => node.id);
        let best = -Infinity;
        for (let mask = 0; mask < 1 << internal.length; mask += 1) {
            const subset = new Set(internal.filter((_, i) => (mask & (1 << i)) !== 0));
            best = Math.max(best, evaluate(subset));
        }
        const frames = collect(task);
        const last = frames[frames.length - 1]!;
        expect(Number(last.meta["bestQ"])).toBeCloseTo(best, 9);

        const chosen = new Set((last.meta["buffers"] as string[]) ?? []);
        expect(evaluate(chosen)).toBeCloseTo(best, 9);
    });

    it("keeps only Pareto-optimal frontier entries", () => {
        const frames = collect(task);
        for (const frame of frames) {
            const list = frame.meta["frontier"];
            if (!Array.isArray(list)) continue;
            const pairs = list as number[][];
            for (let i = 0; i < pairs.length; i += 1) {
                for (let j = 0; j < pairs.length; j += 1) {
                    if (i === j) continue;
                    const a = pairs[i]!;
                    const b = pairs[j]!;
                    const dominates = a[0]! <= b[0]! && a[1]! >= b[1]! && (a[0]! < b[0]! || a[1]! > b[1]!);
                    expect(dominates).toBe(false);
                }
            }
        }
    });

    it("emits well-formed tree frames with every code line used", () => {
        const frames = collect(task);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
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

    it("terminates and is deterministic across repeated runs", () => {
        const first = collect(task);
        const second = collect(task);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(second);
    });
});
