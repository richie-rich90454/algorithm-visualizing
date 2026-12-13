/**
 * weighted-matroid-intersection.test.ts - Exhaustive oracle, invariants,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./weighted-matroid-intersection";

type Edge = [string, string, string, number];

interface Input {
    vertices: string[];
    edges: Edge[];
}

function isCommonIndependent(input: Input, selection: number[]): boolean {
    const parent = input.vertices.map((_, index) => index);
    const find = (value: number): number => (parent[value] === value ? value : find(parent[value] as number));
    const colors = new Set<string>();
    for (const index of selection) {
        const edge = input.edges[index];
        if (!edge) return false;
        const [u, v, color] = edge;
        const a = find(input.vertices.indexOf(u));
        const b = find(input.vertices.indexOf(v));
        if (a === b) return false;
        parent[a] = b;
        if (colors.has(color)) return false;
        colors.add(color);
    }
    return true;
}

/** Exhaustive maximum size and minimum weight at that size. */
function oracle(input: Input): { size: number; weight: number } {
    let size = 0;
    let weight = 0;
    const count = input.edges.length;
    for (let mask = 0; mask < 1 << count; mask += 1) {
        const selection: number[] = [];
        for (let index = 0; index < count; index += 1) if (mask & (1 << index)) selection.push(index);
        if (!isCommonIndependent(input, selection)) continue;
        const value = selection.reduce((sum, index) => sum + (input.edges[index]?.[3] ?? 0), 0);
        if (selection.length > size || (selection.length === size && value < weight)) {
            size = selection.length;
            weight = value;
        }
    }
    return { size, weight };
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomInput(random: () => number): Input {
    const vertexCount = 3 + Math.floor(random() * 3);
    const vertices = Array.from({ length: vertexCount }, (_, i) => String.fromCharCode(65 + i));
    const colors = ["red", "blue", "green"];
    const edges: Edge[] = [];
    const edgeCount = 4 + Math.floor(random() * 5);
    for (let i = 0; i < edgeCount; i += 1) {
        const u = vertices[Math.floor(random() * vertexCount)] as string;
        let v = vertices[Math.floor(random() * vertexCount)] as string;
        if (u === v) v = vertices[(vertices.indexOf(u) + 1) % vertexCount] as string;
        edges.push([u, v, colors[Math.floor(random() * colors.length)] as string, 1 + Math.floor(random() * 6)]);
    }
    return { vertices, edges };
}

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

describe("Weighted Matroid Intersection", () => {
    it("finds the minimum-weight maximum rainbow forest on the default input", () => {
        const input = mod.defaultInput as Input;
        const expected = oracle(input);
        const last = drain().at(-1) as VisualFrame;
        expect(last.meta.size).toBe(expected.size);
        expect(last.meta.weight).toBe(expected.weight);
    });

    it("matches the oracle on random instances", () => {
        const random = seeded(24680);
        for (let trial = 0; trial < 20; trial += 1) {
            const input = randomInput(random);
            const expected = oracle(input);
            const last = drain(input).at(-1) as VisualFrame;
            expect(last.meta.size, `trial ${trial}`).toBe(expected.size);
            expect(last.meta.weight, `trial ${trial}`).toBe(expected.weight);
        }
    });

    it("keeps the chosen set independent after every flip", () => {
        const input = mod.defaultInput as Input;
        for (const frame of drain()) {
            if (frame.codeLineNumber !== 5 && frame.codeLineNumber !== 7) continue;
            const chosen = frame.meta.chosen as number[];
            expect(isCommonIndependent(input, chosen)).toBe(true);
            const weight = chosen.reduce((sum, index) => sum + (input.edges[index]?.[3] ?? 0), 0);
            expect(frame.meta.weight).toBe(weight);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
