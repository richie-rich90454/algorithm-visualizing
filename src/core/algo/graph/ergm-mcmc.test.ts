import { describe, expect, it } from "vitest";
import mod from "./ergm-mcmc";

function frames(input: unknown) {
    return [...mod.run(input)];
}

function stats(graph: Record<string, string[]>) {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((l, i) => [l, i]));
    const adj = labels.map(() => labels.map(() => false));
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            const i = index.get(u)!;
            const j = index.get(v)!;
            adj[i]![j] = true;
            adj[j]![i] = true;
        }
    }
    let edges = 0;
    for (let i = 0; i < labels.length; i += 1) {
        for (let j = i + 1; j < labels.length; j += 1) if (adj[i]![j]) edges += 1;
    }
    let triangles = 0;
    for (let i = 0; i < labels.length; i += 1) {
        for (let j = i + 1; j < labels.length; j += 1) {
            if (!adj[i]![j]) continue;
            for (let k = j + 1; k < labels.length; k += 1) {
                if (adj[i]![k] && adj[j]![k]) triangles += 1;
            }
        }
    }
    return { edges, triangles };
}

describe("Exponential Random Graph Model", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        }
        expect(all.at(-1)?.description).toContain("Done");
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(seen.has(i)).toBe(true);
    });

    it("matches an independent statistic oracle on the observed graph", () => {
        const graph = { A: ["B", "C"], B: ["A", "C"], C: ["A", "B", "D"], D: ["C", "E"], E: ["D"] };
        const expected = stats(graph);
        const last = frames({ ...(mod.defaultInput as Record<string, unknown>), graph } as Record<
            string,
            unknown
        >).at(-1)!;
        expect(last.meta.observedEdges).toBe(expected.edges);
        expect(last.meta.observedTriangles).toBe(expected.triangles);
    });

    it("applies the exact contrastive update", () => {
        const last = frames(mod.defaultInput).at(-1)!;
        const thetaE = last.meta.thetaEdges as number;
        const thetaT = last.meta.thetaTriangles as number;
        const eta = last.meta.eta as number;
        const observedE = last.meta.observedEdges as number;
        const observedT = last.meta.observedTriangles as number;
        const meanE = last.meta.meanEdges as number;
        const meanT = last.meta.meanTriangles as number;
        const expectedE = Number((thetaE + eta * (observedE - meanE)).toFixed(4));
        const expectedT = Number((thetaT + eta * (observedT - meanT)).toFixed(4));
        expect(last.meta.nextThetaEdges).toBe(expectedE);
        expect(last.meta.nextThetaTriangles).toBe(expectedT);
    });

    it("keeps the graph simple and is deterministic", () => {
        const a = frames({ ...(mod.defaultInput as Record<string, unknown>), seed: 13 } as Record<
            string,
            unknown
        >);
        const b = frames({ ...(mod.defaultInput as Record<string, unknown>), seed: 13 } as Record<
            string,
            unknown
        >);
        expect(a.map((f) => f.description)).toEqual(b.map((f) => f.description));
        const seen = new Set<string>();
        for (const edge of a.at(-1)!.edges) {
            expect(edge.sourceId).not.toBe(edge.targetId);
            const key = [edge.sourceId, edge.targetId].sort().join("|");
            expect(seen.has(key)).toBe(false);
            seen.add(key);
        }
    });

    it("handles an empty vertex set without proposing a self-loop", () => {
        const all = frames({ graph: {}, proposals: 5, seed: 1 } as Record<string, unknown>);
        expect(all.at(-1)?.description).toContain("Done");
        expect(all.at(-1)?.meta.accepted).toBe(0);
    });
});
