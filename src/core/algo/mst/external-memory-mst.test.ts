/**
 * external-memory-mst.test.ts – Companion test for External-Memory MST.
 */

import { describe, expect, it } from "vitest";
import mod from "./external-memory-mst";

interface MstInput {
    edges: Array<[string, string, number]>;
    vertices: string[];
    runSize: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every spanning tree and keep the lightest. */
function bruteForceMst(vertices: string[], edges: Array<[string, string, number]>): number {
    const n = vertices.length;
    const m = edges.length;
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << m; mask += 1) {
        let bits = mask;
        let count = 0;
        while (bits > 0) {
            count += bits & 1;
            bits >>>= 1;
        }
        if (count !== n - 1) continue;
        const parent = new Map<string, string>(vertices.map((vertex) => [vertex, vertex]));
        const find = (vertex: string): string => {
            let root = vertex;
            while (parent.get(root) !== root) root = parent.get(root) ?? root;
            return root;
        };
        let weight = 0;
        let valid = true;
        for (let index = 0; index < m; index += 1) {
            if ((mask & (1 << index)) === 0) continue;
            const [u, v, w] = edges[index] ?? ["", "", 0];
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) {
                valid = false;
                break;
            }
            parent.set(ru, rv);
            weight += w;
        }
        if (valid) best = Math.min(best, weight);
    }
    return best;
}

describe("External-Memory MST", () => {
    it("declares complete metadata and education", () => {
        expect(mod.id).toBe("external-memory-mst");
        expect(mod.category).toBe("mst");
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
        const input = mod.defaultInput as MstInput;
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

    it("matches a brute-force spanning tree oracle", () => {
        const input = mod.defaultInput as MstInput;
        const frames = collect(input);
        const last = frames[frames.length - 1];
        expect(last?.meta.totalWeight).toBe(bruteForceMst(input.vertices, input.edges));
        expect(last?.meta.accepted).toBe(input.vertices.length - 1);
    });

    it("stays correct with a different run size", () => {
        const input = mod.defaultInput as MstInput;
        for (const runSize of [2, 4, 9]) {
            const frames = collect({ ...input, runSize });
            const last = frames[frames.length - 1];
            expect(last?.meta.totalWeight).toBe(bruteForceMst(input.vertices, input.edges));
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify(collect(mod.defaultInput));
        const second = JSON.stringify(collect(mod.defaultInput));
        expect(first).toBe(second);
    });
});
