/**
 * distance-sensitivity-oracle.test.ts - Checks every failure distance against Bellman-Ford.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import oracle from "./distance-sensitivity-oracle";

const INPUT = oracle.defaultInput as {
    vertices: string[];
    edges: Array<[string, string, number]>;
    source: string;
    target: string;
};

/** Independent Bellman-Ford shortest distance with one edge removed. */
function bellman(skip: number): number {
    const { vertices, edges, source, target } = INPUT;
    const dist = new Map<string, number>(vertices.map((v) => [v, Infinity]));
    dist.set(source, 0);
    for (let pass = 0; pass < vertices.length - 1; pass += 1) {
        let changed = false;
        edges.forEach(([u, v, w], i) => {
            if (i === skip) return;
            const du = dist.get(u) ?? Infinity;
            const dv = dist.get(v) ?? Infinity;
            if (du + w < dv) {
                dist.set(v, du + w);
                changed = true;
            }
            if (dv + w < du) {
                dist.set(u, dv + w);
                changed = true;
            }
        });
        if (!changed) break;
    }
    const value = dist.get(target) ?? Infinity;
    return value === Infinity ? -1 : value;
}

function allFrames(): VisualFrame[] {
    return [...oracle.run(oracle.defaultInput)];
}

describe("Distance Sensitivity Oracle", () => {
    it("matches the Bellman-Ford oracle for every failed edge", () => {
        const frames = allFrames();
        const last = frames[frames.length - 1]!;
        const distances = last.meta["distances"] as number[];
        expect(distances).toHaveLength(INPUT.edges.length);
        distances.forEach((value, i) => expect(value).toBe(bellman(i)));
        const base = bellman(-1);
        expect(last.meta["baseDistance"]).toBe(base);
        let expectedMost = -1;
        let expectedIncrease = 0;
        distances.forEach((value, i) => {
            const increase = value < 0 ? Infinity : value - base;
            if (increase > expectedIncrease) {
                expectedIncrease = increase;
                expectedMost = i;
            }
        });
        expect(last.meta["mostSensitiveEdge"]).toBe(expectedMost);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = allFrames();
        const lineCount = (oracle.pseudocode ?? []).length;
        const seen = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            seen.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(seen.has(line)).toBe(true);
    });

    it("terminates with a finite number of frames", () => {
        let count = 0;
        for (const _ of oracle.run(oracle.defaultInput)) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(1000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(allFrames())).toBe(JSON.stringify(allFrames()));
    });
});
