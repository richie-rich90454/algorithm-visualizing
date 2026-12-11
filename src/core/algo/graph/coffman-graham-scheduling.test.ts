/**
 * coffman-graham-scheduling.test.ts - Exact optimal-makespan DP oracle,
 * schedule validity, approximation bound, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./coffman-graham-scheduling";

type Dag = Record<string, string[]>;

function verticesOf(dag: Dag): string[] {
    return [...new Set([...Object.keys(dag), ...Object.values(dag).flat()])].sort();
}

/** Exact minimum makespan by DP over completed-vertex masks. */
function optimalMakespan(dag: Dag, width: number): number {
    const vertices = verticesOf(dag);
    const index = new Map(vertices.map((vertex, i) => [vertex, i] as const));
    const n = vertices.length;
    const predecessorMask = vertices.map((vertex) => {
        let mask = 0;
        for (const [source, targets] of Object.entries(dag)) {
            if (targets.map(String).includes(vertex)) {
                mask |= 1 << (index.get(source) ?? 0);
            }
        }
        return mask;
    });
    const full = (1 << n) - 1;
    const memo = new Map<number, number>();
    const solve = (done: number): number => {
        if (done === full) return 0;
        const cached = memo.get(done);
        if (cached !== undefined) return cached;
        const available: number[] = [];
        for (let v = 0; v < n; v += 1) {
            if ((done & (1 << v)) === 0 && (predecessorMask[v] & ~done) === 0) available.push(v);
        }
        let best = Number.POSITIVE_INFINITY;
        for (let subset = 1; subset < 1 << available.length; subset += 1) {
            let size = 0;
            for (let bit = 0; bit < available.length; bit += 1) if (subset & (1 << bit)) size += 1;
            if (size > width) continue;
            let next = done;
            for (let bit = 0; bit < available.length; bit += 1) {
                if (subset & (1 << bit)) next |= 1 << available[bit];
            }
            best = Math.min(best, 1 + solve(next));
        }
        memo.set(done, best);
        return best;
    };
    return solve(0);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function checkSchedule(dag: Dag, layers: string[][], width: number): void {
    const seen = new Set<string>();
    const layerOf = new Map<string, number>();
    layers.forEach((layer, index) => {
        expect(layer.length).toBeLessThanOrEqual(width);
        for (const vertex of layer) {
            expect(seen.has(vertex)).toBe(false);
            seen.add(vertex);
            layerOf.set(vertex, index);
        }
    });
    expect([...seen].sort()).toEqual(verticesOf(dag));
    for (const [source, targets] of Object.entries(dag)) {
        for (const target of targets.map(String)) {
            expect(layerOf.get(source)).toBeLessThan(layerOf.get(target) ?? 0);
        }
    }
}

const DAGS: Dag[] = [
    (mod.defaultInput as { graph: Dag }).graph,
    { A: ["B"], B: ["C"], C: ["D"] },
    { A: ["C"], B: ["C"], A2: ["D"], B2: ["D"], C: ["E"], D: ["E"] },
];

describe("Coffman-Graham Scheduling", () => {
    it("is optimal for two machines and respects precedence and width", () => {
        for (const dag of DAGS) {
            const frames = [...mod.run({ graph: dag, width: 2 })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            const layers = final?.["layers"] as string[][];
            checkSchedule(dag, layers, 2);
            expect(layers.length).toBe(optimalMakespan(dag, 2));
        }
    });

    it("stays within the (2 − 2/W) approximation bound for wider machines", () => {
        for (const dag of DAGS) {
            for (const width of [3, 4]) {
                const frames = [...mod.run({ graph: dag, width })];
                const final = frames[frames.length - 1]?.meta;
                const layers = final?.["layers"] as string[][];
                checkSchedule(dag, layers, width);
                const optimum = optimalMakespan(dag, width);
                expect(layers.length).toBeLessThanOrEqual((2 - 2 / width) * optimum + 1e-9);
            }
        }
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1)
            expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
