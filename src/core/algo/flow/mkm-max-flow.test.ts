/**
 * mkm-max-flow.test.ts – Companion test for MKM maximum flow.
 */

import { describe, expect, it } from "vitest";
import mod from "./mkm-max-flow";

interface FlowInput {
    edges: Array<[string, string, number]>;
    vertices: string[];
    source: string;
    sink: string;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: the minimum s-t cut by subset enumeration. */
function minCutOracle(input: FlowInput): number {
    const { edges, vertices, source, sink } = input;
    const n = vertices.length;
    const sourceIndex = vertices.indexOf(source);
    const sinkIndex = vertices.indexOf(sink);
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        if ((mask & (1 << sourceIndex)) === 0) continue;
        if ((mask & (1 << sinkIndex)) !== 0) continue;
        let cut = 0;
        for (const [u, v, capacity] of edges) {
            const inU = (mask & (1 << vertices.indexOf(u))) !== 0;
            const inV = (mask & (1 << vertices.indexOf(v))) !== 0;
            if (inU && !inV) cut += capacity;
        }
        best = Math.min(best, cut);
    }
    return best;
}

const cases: FlowInput[] = [
    {
        edges: [
            ["S", "A", 2],
            ["S", "B", 3],
            ["A", "T", 3],
            ["B", "T", 2],
        ],
        vertices: ["S", "A", "B", "T"],
        source: "S",
        sink: "T",
    },
    {
        edges: [
            ["S", "A", 5],
            ["A", "B", 2],
            ["B", "T", 5],
        ],
        vertices: ["S", "A", "B", "T"],
        source: "S",
        sink: "T",
    },
];

describe("MKM Max Flow", () => {
    it("declares complete metadata and education", () => {
        expect(mod.id).toBe("mkm-max-flow");
        expect(mod.category).toBe("flow");
        expect(mod.pseudocode?.length).toBeGreaterThanOrEqual(5);
        expect(mod.pseudocode?.length).toBeLessThanOrEqual(12);
        const education = mod.education;
        expect(education?.intuition.length).toBeGreaterThan(0);
        expect(education?.invariants.length).toBeGreaterThan(0);
        expect(education?.correctness.length).toBeGreaterThan(0);
        expect(education?.complexityRationale.length).toBeGreaterThan(0);
        expect(education?.uses.length).toBeGreaterThan(0);
        expect(education?.references.length).toBeGreaterThan(0);
        expect(education?.workedExample.length).toBeGreaterThan(0);
    });

    it("emits well-formed frames that terminate", () => {
        const input = mod.defaultInput as FlowInput;
        const frames = collect(input);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBe(input.vertices.length);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("matches the min-cut oracle on the default network", () => {
        const input = mod.defaultInput as FlowInput;
        const frames = collect(input);
        const last = frames[frames.length - 1];
        expect(last?.meta.maxFlow).toBe(minCutOracle(input));
        expect(last?.meta.flow).toBe(minCutOracle(input));
    });

    it("matches the min-cut oracle on several networks", () => {
        for (const input of cases) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            expect(last?.meta.maxFlow).toBe(minCutOracle(input));
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify(collect(mod.defaultInput));
        const second = JSON.stringify(collect(mod.defaultInput));
        expect(first).toBe(second);
    });
});
