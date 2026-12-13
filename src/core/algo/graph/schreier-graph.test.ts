/**
 * schreier-graph.test.ts - Bitmask orbit oracle, frame shape, pseudocode
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./schreier-graph";
import type { VisualFrame } from "@/types";

interface Input {
    n: number;
    k: number;
    generators: number[][];
    start: number[];
}

function maskOf(subset: number[]): number {
    return subset.reduce((mask, item) => mask | (1 << item), 0);
}

/** Independent oracle: orbit closure on bitmasks instead of sorted arrays. */
function oracleOrbit(input: Input): number[] {
    const { n, generators, start } = input;
    const image = (generator: number[], mask: number): number => {
        let out = 0;
        for (let item = 0; item < n; item += 1) {
            if ((mask & (1 << item)) !== 0) out |= 1 << (generator[item] as number);
        }
        return out;
    };
    const seen = new Set<number>([maskOf(start)]);
    const queue = [maskOf(start)];
    while (queue.length > 0) {
        const current = queue.shift() as number;
        for (const generator of generators) {
            const next = image(generator, current);
            if (!seen.has(next)) {
                seen.add(next);
                queue.push(next);
            }
        }
    }
    return [...seen].sort((a, b) => a - b);
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Schreier Graph", () => {
    it("matches an independent bitmask orbit closure", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        const last = frames.at(-1)!;
        const orbit = (last.meta["orbit"] as string[]).map((label) =>
            maskOf([...label].map((character) => Number(character))),
        );
        expect(orbit.sort((a, b) => a - b)).toEqual(oracleOrbit(input));
        expect(last.meta["vertexCount"]).toBe(oracleOrbit(input).length);
        expect(last.meta["edgeCount"]).toBe(oracleOrbit(input).length * input.generators.length);
    });

    it("keeps a self-loop when a generator fixes the only orbit element", () => {
        const last = collect({
            n: 3,
            k: 1,
            generators: [[0, 2, 1]],
            start: [0],
        }).at(-1)!;
        expect(last.meta["vertexCount"]).toBe(1);
        expect(last.meta["edgeCount"]).toBe(1);
        expect(last.edges).toHaveLength(1);
    });

    it("connects every edge endpoint to a vertex in the frame", () => {
        for (const frame of collect()) {
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
