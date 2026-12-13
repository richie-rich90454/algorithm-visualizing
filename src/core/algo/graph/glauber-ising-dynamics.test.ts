/**
 * glauber-ising-dynamics.test.ts - Independent energy and flip-probability
 * oracle, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./glauber-ising-dynamics";
import type { VisualFrame } from "@/types";

const GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D", "E"],
    D: ["B", "C"],
    E: ["C"],
};

function edgePairs(graph: Record<string, string[]>): Array<[string, string]> {
    const seen = new Set<string>();
    const pairs: Array<[string, string]> = [];
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (!seen.has(key)) {
                seen.add(key);
                pairs.push(u < v ? [u, v] : [v, u]);
            }
        }
    }
    return pairs;
}

function spinMap(frame: VisualFrame): Map<string, number> {
    const map = new Map<string, number>();
    for (const entry of frame.meta["spins"] as string[]) {
        const [label, value] = entry.split(":");
        map.set(label!, Number(value));
    }
    return map;
}

function energyOf(spins: Map<string, number>, field = 0): number {
    let energy = 0;
    for (const [u, v] of edgePairs(GRAPH)) energy -= (spins.get(u) ?? 0) * (spins.get(v) ?? 0);
    for (const value of spins.values()) energy -= field * value;
    return energy;
}

function magnetizationOf(spins: Map<string, number>): number {
    let total = 0;
    for (const value of spins.values()) total += value;
    return total;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Glauber Dynamics (Ising Model)", () => {
    it("reports the true energy and magnetization on every frame", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            const spins = spinMap(frame);
            expect(frame.meta["energy"]).toBeCloseTo(energyOf(spins), 9);
            expect(frame.meta["magnetization"]).toBe(magnetizationOf(spins));
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("changes at most one spin between consecutive frames", () => {
        const frames = collect(mod.defaultInput);
        for (let index = 1; index < frames.length; index += 1) {
            const before = spinMap(frames[index - 1]!);
            const after = spinMap(frames[index]!);
            let changed = 0;
            for (const [label, value] of after) {
                if (before.get(label) !== value) changed += 1;
            }
            expect(changed).toBeLessThanOrEqual(1);
        }
    });

    it("matches the heat-bath probability recomputed from the pre-flip spins", () => {
        const input = mod.defaultInput as { temperature: number };
        const frames = collect(mod.defaultInput);
        const temperature = input.temperature;
        for (const frame of frames) {
            if (!("flipProbability" in frame.meta)) continue;
            const vertex = frame.meta["vertex"] as string;
            const flipped = frame.meta["flipped"] as boolean;
            const post = spinMap(frame);
            const pre = new Map(post);
            if (flipped) pre.set(vertex, -(post.get(vertex) ?? 1));
            let local = 0;
            for (const neighbor of GRAPH[vertex] ?? []) local += pre.get(neighbor) ?? 0;
            const expected = 1 / (1 + Math.exp((-2 * local) / temperature));
            expect(frame.meta["localField"]).toBe(local);
            expect(frame.meta["flipProbability"]).toBeCloseTo(expected, 12);
        }
    });

    it("aligns every spin with its local field at zero temperature", () => {
        const frames = collect({ ...(mod.defaultInput as object), temperature: 0, steps: 8 });
        for (const frame of frames) {
            if (!("flipProbability" in frame.meta)) continue;
            const local = frame.meta["localField"] as number;
            if (local === 0) continue;
            const spins = spinMap(frame);
            const vertex = frame.meta["vertex"] as string;
            expect(spins.get(vertex)).toBe(local > 0 ? 1 : -1);
        }
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
