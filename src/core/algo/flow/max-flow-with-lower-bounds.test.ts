/**
 * max-flow-with-lower-bounds.test.ts - Exhaustive flow enumeration oracle,
 * frame shape, line coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./max-flow-with-lower-bounds";

type EdgeSpec = [string, string, number, number];
interface Input {
    vertices: string[];
    edges: EdgeSpec[];
    source: string;
    sink: string;
}

const enumerateFlows = (edges: EdgeSpec[]): number[][] => {
    let acc: number[][] = [[]];
    for (const [, , lo, hi] of edges) {
        const next: number[][] = [];
        for (const prefix of acc) {
            for (let value = lo; value <= hi; value += 1) {
                next.push([...prefix, value]);
            }
        }
        acc = next;
    }
    return acc;
};

/** Independent oracle: try every integer flow and keep the best conserving one. */
function bruteForce(input: Input): { value: number; flows: number[] } | null {
    let best: { value: number; flows: number[] } | null = null;
    for (const flows of enumerateFlows(input.edges)) {
        const net = new Map<string, number>(input.vertices.map((v) => [v, 0]));
        input.edges.forEach(([u, v], index) => {
            const f = flows[index] as number;
            net.set(u, (net.get(u) ?? 0) - f);
            net.set(v, (net.get(v) ?? 0) + f);
        });
        const conserved = input.vertices.every(
            (v) => v === input.source || v === input.sink || (net.get(v) ?? 0) === 0,
        );
        if (!conserved) continue;
        const value = -(net.get(input.source) ?? 0);
        if (value < 0) continue;
        if (best === null || value > best.value) {
            best = { value, flows };
        }
    }
    return best;
}

const checkFrames = (frames: VisualFrame[], input: Input): void => {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(input.vertices.length + 2);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const edge of frame.edges) {
            expect(frame.entities.some((e) => e.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((e) => e.id === edge.targetId)).toBe(true);
        }
    });
};

describe("Maximum Flow with Lower Bounds", () => {
    it("finds the optimal value on the default network", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = bruteForce(input);
        expect(expected?.value).toBe(4);
        expect(frames.at(-1)?.meta["value"]).toBe(expected?.value);
    });

    it("matches exhaustive enumeration on seeded random networks", () => {
        let seed = 13579;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const vertices = ["S", "A", "B", "T"];
            const edges: EdgeSpec[] = [];
            for (let i = 0; i < 4; i += 1) {
                const u = vertices[Math.floor(rand() * vertices.length)] as string;
                const v = vertices[Math.floor(rand() * vertices.length)] as string;
                const lo = Math.floor(rand() * 2);
                const hi = lo + Math.floor(rand() * 3);
                if (u !== v) edges.push([u, v, lo, hi]);
            }
            const input: Input = { vertices, edges, source: "S", sink: "T" };
            const expected = bruteForce(input);
            const frames = [...mod.run(input)];
            checkFrames(frames, input);
            if (expected === null) {
                expect(frames.at(-1)?.meta["feasible"]).toBe(false);
            } else {
                expect(frames.at(-1)?.meta["value"]).toBe(expected.value);
            }
        }
    });

    it("reports infeasible lower bounds", () => {
        const input: Input = {
            vertices: ["S", "A", "T"],
            edges: [
                ["S", "A", 0, 1],
                ["A", "T", 2, 2],
            ],
            source: "S",
            sink: "T",
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        expect(frames.at(-1)?.meta["feasible"]).toBe(false);
        expect(bruteForce(input)).toBeNull();
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
