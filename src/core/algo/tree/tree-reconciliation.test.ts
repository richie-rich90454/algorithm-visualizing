/**
 * tree-reconciliation.test.ts – Checks for the LCA duplication-loss mapping.
 */

import { describe, expect, it } from "vitest";
import module from "./tree-reconciliation";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; label: string; state: string }>;
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

type Pair = [string, string];

const GENE_EDGES: Pair[] = [
    ["G1", "G2"],
    ["G1", "G3"],
    ["G2", "G4"],
    ["G2", "G5"],
    ["G3", "G6"],
    ["G3", "G7"],
];
const SPECIES_EDGES: Pair[] = [
    ["S1", "S2"],
    ["S1", "S3"],
    ["S2", "S4"],
    ["S2", "S5"],
    ["S3", "S6"],
    ["S3", "S7"],
];
const LEAF_SPECIES: Record<string, string> = { G4: "S4", G5: "S4", G6: "S4", G7: "S7" };

function frames(input: unknown = module.defaultInput): Frame[] {
    return [...module.run(input)] as unknown as Frame[];
}

function treeFrom(edges: Pair[], root: string): { children: Map<string, string[]>; ancestors: Map<string, string[]> } {
    const adjacency = new Map<string, string[]>();
    for (const [a, b] of edges) {
        adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
        adjacency.set(b, [...(adjacency.get(b) ?? []), a]);
    }
    const children = new Map<string, string[]>();
    const parent = new Map<string, string | null>([[root, null]]);
    const queue = [root];
    while (queue.length > 0) {
        const v = queue.shift() as string;
        for (const w of adjacency.get(v) ?? []) {
            if (!parent.has(w)) {
                parent.set(w, v);
                children.set(v, [...(children.get(v) ?? []), w]);
                queue.push(w);
            }
        }
    }
    const ancestors = new Map<string, string[]>();
    for (const node of adjacency.keys()) {
        const chain: string[] = [];
        let current: string | null = node;
        while (current !== null) {
            chain.push(current);
            current = parent.get(current) ?? null;
        }
        ancestors.set(node, chain);
    }
    return { children, ancestors };
}

/** Independent oracle: ancestor-set LCA plus the same duplication/loss definition. */
function reconcile(): { duplications: number; losses: number } {
    const gene = treeFrom(GENE_EDGES, "G1");
    const species = treeFrom(SPECIES_EDGES, "S1");
    const depth = new Map<string, number>();
    for (const [node, chain] of species.ancestors) {
        depth.set(node, chain.length - 1);
    }
    const lca = (a: string, b: string): string => {
        const common = new Set(species.ancestors.get(a) ?? []);
        return (species.ancestors.get(b) ?? []).find((node) => common.has(node)) ?? "S1";
    };
    const distance = (a: string, b: string): number => {
        const meet = lca(a, b);
        return (depth.get(a) ?? 0) + (depth.get(b) ?? 0) - 2 * (depth.get(meet) ?? 0);
    };

    const mapped = new Map<string, string>();
    let duplications = 0;
    let losses = 0;
    const visit = (node: string): void => {
        const children = gene.children.get(node) ?? [];
        for (const child of children) {
            visit(child);
        }
        let speciesOfNode: string;
        if (children.length === 0) {
            speciesOfNode = LEAF_SPECIES[node] ?? "S1";
        } else {
            speciesOfNode = mapped.get(children[0] as string) as string;
            for (let i = 1; i < children.length; i += 1) {
                speciesOfNode = lca(speciesOfNode, mapped.get(children[i] as string) as string);
            }
        }
        mapped.set(node, speciesOfNode);
        if (children.some((child) => mapped.get(child) === speciesOfNode)) {
            duplications += 1;
        }
        for (const child of children) {
            losses += distance(mapped.get(child) as string, speciesOfNode);
        }
    };
    visit("G1");
    return { duplications, losses };
}

describe("Tree Reconciliation", () => {
    it("matches the independent LCA oracle", () => {
        const last = frames().at(-1) as Frame;
        const expected = reconcile();
        expect(last.meta.duplications).toBe(expected.duplications);
        expect(last.meta.losses).toBe(expected.losses);
        expect(last.meta.duplications).toBe(2);
        expect(last.meta.losses).toBe(6);
    });

    it("handles a gene tree that fits the species tree exactly", () => {
        const last = frames({
            geneEdges: [
                ["G1", "G2"],
                ["G1", "G3"],
            ],
            geneRoot: "G1",
            speciesEdges: SPECIES_EDGES,
            speciesRoot: "S1",
            leafSpecies: { G2: "S4", G3: "S7" },
        }).at(-1) as Frame;
        expect(last.meta.duplications).toBe(0);
        expect(last.meta.losses).toBe(4);
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("tree");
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
