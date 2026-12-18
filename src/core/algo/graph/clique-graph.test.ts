/**
 * clique-graph.test.ts - checks the clique orbit against an independent builder.
 */

import { describe, expect, it } from "vitest";
import module from "./clique-graph";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; label: string; state: string }>;
    edges: Array<{ id: string; sourceId: string; targetId: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const ADJ: Record<string, string[]> = { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] };

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

function neighborsOf(adj: Record<string, string[]>, v: string): Set<string> {
    return new Set(adj[v] ?? []);
}

/** Independent oracle: all maximal cliques by growth from every vertex. */
function maxCliques(adj: Record<string, string[]>): string[][] {
    const labels = Object.keys(adj).sort();
    const out: string[][] = [];
    for (const start of labels) {
        const candidate = [start];
        for (const other of labels) {
            if (other === start) continue;
            if (candidate.every((member) => neighborsOf(adj, member).has(other))) {
                candidate.push(other);
            }
        }
        const maximal = labels.every(
            (outside) =>
                candidate.includes(outside) ||
                !candidate.every((m) => neighborsOf(adj, m).has(outside)),
        );
        if (maximal) {
            const sorted = [...candidate].sort();
            if (!out.some((clique) => clique.join() === sorted.join())) out.push(sorted);
        }
    }
    return out;
}

function cliqueGraphOf(cliques: string[][]): Record<string, string[]> {
    const adj: Record<string, string[]> = {};
    cliques.forEach((_, i) => {
        adj[`q${i}`] = [];
    });
    for (let i = 0; i < cliques.length; i += 1) {
        for (let j = i + 1; j < cliques.length; j += 1) {
            if ((cliques[i] as string[]).some((v) => (cliques[j] as string[]).includes(v))) {
                adj[`q${i}`]?.push(`q${j}`);
                adj[`q${j}`]?.push(`q${i}`);
            }
        }
    }
    return adj;
}

function oracleOrbit(): { sizes: number[]; fixedPoint: boolean } {
    const signatures: string[] = [];
    const sizes: number[] = [];
    let adj = ADJ;
    for (let guard = 0; guard < 20; guard += 1) {
        const cliques = maxCliques(adj);
        const signature = JSON.stringify(cliques.map((c) => [...c].sort()).sort());
        const previous = signatures.indexOf(signature);
        if (previous !== -1) {
            return { sizes, fixedPoint: signatures.length - previous === 1 };
        }
        signatures.push(signature);
        sizes.push(cliques.length);
        adj = cliqueGraphOf(cliques);
    }
    return { sizes, fixedPoint: false };
}

describe("CliqueGraph", () => {
    it("matches the independent orbit", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const oracle = oracleOrbit();
        expect(last.meta.orbit).toEqual(oracle.sizes);
        expect(last.meta.fixedPoint).toBe(oracle.fixedPoint);
        expect(oracle.fixedPoint).toBe(true);
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (module.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
