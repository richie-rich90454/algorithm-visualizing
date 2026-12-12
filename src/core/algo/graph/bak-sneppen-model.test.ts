/**
 * bak-sneppen-model.test.ts – Independent replay oracle, update-set
 * invariant, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bak-sneppen-model";
import type { VisualFrame } from "@/types";

type BakInput = {
    graph: Record<string, string[]>;
    steps: number;
    seed: number;
};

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

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Independent replay of the update rule, mirroring the deterministic draws. */
function replay(input: BakInput): { fitness: Record<string, number>; minima: string[] } {
    const ids = Object.keys(input.graph).sort();
    const rng = mulberry32(input.seed);
    const fitness: Record<string, number> = {};
    for (const id of ids) fitness[id] = rng();
    const neighbors = new Map<string, string[]>();
    for (const id of ids) neighbors.set(id, []);
    const seen = new Set<string>();
    for (const u of ids) {
        for (const v of [...(input.graph[u] ?? [])].sort()) {
            if (!neighbors.has(v) || u === v) continue;
            const key = [u, v].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            neighbors.get(u)?.push(v);
            neighbors.get(v)?.push(u);
        }
    }
    const minima: string[] = [];
    for (let round = 0; round < input.steps; round += 1) {
        let minId = ids[0] as string;
        for (const id of ids) if ((fitness[id] as number) < (fitness[minId] as number)) minId = id;
        minima.push(minId);
        fitness[minId] = rng();
        for (const neighbor of neighbors.get(minId) ?? []) fitness[neighbor] = rng();
    }
    return { fitness, minima };
}

describe("Bak-Sneppen Model", () => {
    it("matches the independent replay", () => {
        const input = mod.defaultInput as BakInput;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = replay(input);
        const last = frames[frames.length - 1]?.meta;
        const got = last?.["fitness"] as Record<string, number>;
        for (const id of Object.keys(expected.fitness)) {
            expect(got[id]).toBeCloseTo(expected.fitness[id] as number, 12);
        }
    });

    it("updates exactly the closed neighborhood each round", () => {
        const input = mod.defaultInput as BakInput;
        const frames = [...mod.run(input)];
        const minima = replay(input).minima;
        const undirected = new Map<string, Set<string>>();
        for (const id of Object.keys(input.graph)) undirected.set(id, new Set());
        for (const [u, list] of Object.entries(input.graph)) {
            for (const v of list) {
                undirected.get(u)?.add(v);
                undirected.get(v)?.add(u);
            }
        }
        const updates = frames.filter((frame) => frame.codeLineNumber === 3);
        expect(updates.length).toBe(input.steps);
        updates.forEach((frame, index) => {
            const minId = minima[index] as string;
            const expected = new Set([minId, ...(undirected.get(minId) ?? [])]);
            const got = new Set((frame.meta["updated"] as string[]) ?? []);
            expect(got).toEqual(expected);
        });
    });

    it("keeps every fitness inside [0, 1)", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const values = frame.entities.map((entity) => Number(entity.metadata["fitness"]));
            for (const value of values) {
                expect(value).toBeGreaterThanOrEqual(0);
                expect(value).toBeLessThan(1);
            }
        }
    });

    it("references every pseudocode line on the default input", () => {
        const referenced = new Set(
            [...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first.map((frame) => frame.meta))).toBe(
            JSON.stringify(second.map((frame) => frame.meta)),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
