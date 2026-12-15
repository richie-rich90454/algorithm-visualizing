/**
 * neat.test.ts - Independent network evaluation, graph shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./neat";
import type { VisualFrame } from "@/types";

interface Conn {
    from: number;
    to: number;
    weight: number;
    enabled: boolean;
}

interface Export {
    nodes: number[];
    kinds: string[];
    conns: Conn[];
}

const XOR = [
    [0, 0, 0],
    [0, 1, 1],
    [1, 0, 1],
    [1, 1, 0],
];

/** Re-evaluate an exported genome without using the module's own code. */
function evaluateExport(g: Export, patterns: number[][]): number[] {
    const enabled = g.conns.filter((c) => c.enabled);
    const indegree = new Map<number, number>();
    for (const n of g.nodes) indegree.set(n, 0);
    for (const c of enabled) indegree.set(c.to, (indegree.get(c.to) ?? 0) + 1);
    const queue = g.nodes.filter((n) => (indegree.get(n) ?? 0) === 0);
    const order: number[] = [];
    while (queue.length > 0) {
        const n = queue.shift()!;
        order.push(n);
        for (const c of enabled) {
            if (c.from !== n) continue;
            const d = (indegree.get(c.to) ?? 0) - 1;
            indegree.set(c.to, d);
            if (d === 0) queue.push(c.to);
        }
    }
    expect(order.length).toBe(g.nodes.length);
    return patterns.map(([a, b]) => {
        const value = new Map<number, number>();
        for (const n of order) {
            const kind = g.kinds[g.nodes.indexOf(n)] ?? "hidden";
            if (kind === "input") {
                value.set(n, n === 0 ? a! : b!);
                continue;
            }
            let sum = 0;
            for (const c of enabled) {
                if (c.to === n) sum += (value.get(c.from) ?? 0) * c.weight;
            }
            value.set(n, kind === "output" ? 1 / (1 + Math.exp(-sum)) : Math.tanh(sum));
        }
        return value.get(2) ?? 0;
    });
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.directed).toBe(true);
        }
    });
}

describe("NEAT", () => {
    it("exports a champion whose independent evaluation matches the reported fitness", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const champion: Export = {
            nodes: final["championNodes"] as number[],
            kinds: final["championKinds"] as string[],
            conns: final["championConns"] as unknown as Conn[],
        };
        const outputs = evaluateExport(champion, XOR);
        const reported = final["xorOutputs"] as number[];
        outputs.forEach((value, i) => expect(value).toBeCloseTo(reported[i]!, 10));
        const fitness = 4 - XOR.reduce((sum, [, , target], i) => sum + (outputs[i]! - target!) ** 2, 0);
        expect(Number(final["bestFitness"])).toBeCloseTo(fitness, 6);
    });

    it("keeps the champion acyclic and consistent with its edges", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        const nodes = final["championNodes"] as number[];
        const conns = final["championConns"] as unknown as Conn[];
        for (const c of conns) {
            expect(nodes).toContain(c.from);
            expect(nodes).toContain(c.to);
            expect(c.from).not.toBe(c.to);
        }
        const adjacency = new Map<number, number[]>();
        for (const n of nodes) adjacency.set(n, []);
        for (const c of conns) if (c.enabled) adjacency.get(c.from)!.push(c.to);
        const color = new Map<number, number>();
        const visit = (n: number): boolean => {
            color.set(n, 1);
            for (const m of adjacency.get(n) ?? []) {
                if (color.get(m) === 1) return false;
                if (!color.get(m) && !visit(m)) return false;
            }
            color.set(n, 2);
            return true;
        };
        for (const n of nodes) if (!color.get(n)) expect(visit(n)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
