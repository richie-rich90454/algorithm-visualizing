/**
 * energy-game.test.ts - Independent memoryless-strategy oracle, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./energy-game";
import type { VisualFrame } from "@/types";

type Weighted = Record<string, Array<[string, number]>>;

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate memoryless strategies and take max-min. */
function oracleValues(adjacency: Weighted, maxVertices: string[]): Map<string, number> {
    const vertices = Object.keys(adjacency).sort();
    const max = new Set(maxVertices);
    const weight = (u: string, v: string): number => {
        const edge = (adjacency[u] ?? []).find(([w]) => w === v);
        return edge ? edge[1] : 0;
    };
    const strategies = (player: "max" | "min"): Array<Map<string, string>> => {
        const owned = vertices.filter((v) => (player === "max") === max.has(v));
        const result: Array<Map<string, string>> = [];
        const build = (i: number, current: Map<string, string>): void => {
            if (i === owned.length) {
                result.push(new Map(current));
                return;
            }
            const v = owned[i];
            for (const [w] of adjacency[v] ?? []) {
                current.set(v, w);
                build(i + 1, current);
            }
            current.delete(v);
        };
        build(0, new Map());
        return result;
    };
    const maxStrategies = strategies("max");
    const minStrategies = strategies("min");
    const value = new Map<string, number>();
    for (const start of vertices) {
        let best = Infinity;
        for (const sigma of maxStrategies) {
            let worst = -Infinity;
            for (const tau of minStrategies) {
                const nextOf = new Map<string, string>();
                for (const v of vertices) {
                    const choice = max.has(v) ? sigma.get(v) : tau.get(v);
                    if (choice !== undefined) nextOf.set(v, choice);
                }
                if (!nextOf.has(start)) {
                    worst = Math.max(worst, Infinity);
                    continue;
                }
                const seen = new Map<string, { sum: number; index: number }>();
                let pos = start;
                let sum = 0;
                let minPrefix = 0;
                while (!seen.has(pos)) {
                    seen.set(pos, { sum, index: seen.size });
                    const next = nextOf.get(pos) as string;
                    sum += weight(pos, next);
                    minPrefix = Math.min(minPrefix, sum);
                    pos = next;
                }
                const cycleStart = seen.get(pos) as { sum: number; index: number };
                const cycleSum = sum - cycleStart.sum;
                const credit = cycleSum < 0 ? Infinity : Math.max(0, -minPrefix);
                worst = Math.max(worst, credit);
            }
            best = Math.min(best, worst);
        }
        value.set(start, best);
    }
    return value;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function randomWeighted(seed: number): { graph: Weighted; max: string[] } {
    const rand = lcg(seed);
    const vertices = ["A", "B", "C", "D"];
    const graph: Weighted = {};
    for (const v of vertices) {
        const targets = new Set<string>();
        while (targets.size < 1 + Math.floor(rand() * 2)) {
            targets.add(vertices[Math.floor(rand() * vertices.length)]);
        }
        graph[v] = [...targets].sort().map((w) => [w, Math.floor(rand() * 5) - 2]);
    }
    const max = vertices.filter(() => rand() < 0.5);
    if (max.length === 0) max.push("A");
    return { graph, max };
}

function compareValues(frames: VisualFrame[], adjacency: Weighted, max: string[]): void {
    const last = frames.at(-1) as VisualFrame;
    const reported = last.meta["values"] as Record<string, string>;
    const expected = oracleValues(adjacency, max);
    for (const [vertex, value] of expected) {
        if (value === Infinity) {
            expect(reported[vertex]).toBe("inf");
        } else {
            expect(Number(reported[vertex])).toBe(value);
        }
    }
}

describe("Energy Game", () => {
    it("matches an independent max-min strategy oracle", () => {
        const cases = [
            mod.defaultInput as { graph: Weighted; max: string[] },
            randomWeighted(3),
            randomWeighted(13),
            randomWeighted(29),
            { graph: { A: [["B", 1]], B: [["A", -1]] } as Weighted, max: ["A"] },
            { graph: { A: [["B", -1]], B: [["A", 1]] } as Weighted, max: ["A"] },
        ];
        for (const task of cases) {
            const frames = collect(task);
            checkFrames(frames);
            compareValues(frames, task.graph, task.max);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
