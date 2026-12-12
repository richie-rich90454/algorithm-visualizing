/**
 * parametric-shortest-path.test.ts – Sampled Bellman-Ford oracle.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import parametricShortestPath from "./parametric-shortest-path";

interface ParametricInput {
    vertices: string[];
    edges: Array<[string, string, number, number]>;
    start: string;
    target: string;
    lambdaMax: number;
}

type SegmentTuple = [number, number, number, number];

/** Independent oracle: ordinary Bellman-Ford at a fixed λ. */
function numericDistances(input: ParametricInput, lambda: number): Map<string, number> {
    const dist = new Map<string, number>(input.vertices.map((vertex) => [vertex, Infinity]));
    dist.set(input.start, 0);
    for (let pass = 0; pass < input.vertices.length - 1; pass += 1) {
        for (const [u, v, a, b] of input.edges) {
            const du = dist.get(u) ?? Infinity;
            if (du === Infinity) {
                continue;
            }
            const candidate = du + a + b * lambda;
            if (candidate < (dist.get(v) ?? Infinity)) {
                dist.set(v, candidate);
            }
        }
    }
    return dist;
}

function evaluate(segments: SegmentTuple[], lambda: number): number {
    for (const [lo, hi, slope, intercept] of segments) {
        if (lambda >= lo - 1e-9 && lambda <= hi + 1e-9) {
            return slope * lambda + intercept;
        }
    }
    return Infinity;
}

function collectFrames(input: ParametricInput): VisualFrame[] {
    return [...parametricShortestPath.run(input)];
}

describe("ParametricShortestPath", () => {
    const inputs: ParametricInput[] = [
        parametricShortestPath.defaultInput as ParametricInput,
        {
            vertices: ["A", "B", "C", "D", "E"],
            edges: [
                ["A", "B", 2, 0],
                ["A", "C", 0, 1],
                ["C", "B", 4, -0.5],
                ["B", "D", 1, 1],
                ["C", "D", 6, -0.4],
                ["D", "E", 2, 0],
                ["B", "E", 5, -0.2],
            ],
            start: "A",
            target: "E",
            lambdaMax: 8,
        },
    ];

    it("matches numeric Bellman-Ford at every sampled λ", () => {
        for (const input of inputs) {
            const frames = collectFrames(input);
            const last = frames[frames.length - 1];
            const functions = last?.meta.functions as Record<string, SegmentTuple[]>;
            for (let lambda = 0; lambda <= input.lambdaMax + 1e-9; lambda += 0.1) {
                const expected = numericDistances(input, lambda);
                for (const vertex of input.vertices) {
                    const value = evaluate(functions[vertex] ?? [], lambda);
                    const oracle = expected.get(vertex) ?? Infinity;
                    if (oracle === Infinity) {
                        expect(value).toBe(Infinity);
                    } else {
                        expect(value).toBeCloseTo(oracle, 6);
                    }
                }
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collectFrames(inputs[0] as ParametricInput);
        const pseudocodeLength = parametricShortestPath.pseudocode?.length ?? 0;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(parametricShortestPath.visualType);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudocodeLength);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set<string>();
            for (const entity of frame.entities) {
                expect(ids.has(entity.id)).toBe(false);
                ids.add(entity.id);
                expect(entity.metadata).toBeTypeOf("object");
            }
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            Array.from({ length: pseudocodeLength }, (_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const first = collectFrames(inputs[0] as ParametricInput);
        const second = collectFrames(inputs[0] as ParametricInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
