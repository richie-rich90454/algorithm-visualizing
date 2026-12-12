/**
 * additive-phylogeny.test.ts – Exact distance oracle, frame shape,
 * determinism, and termination for additive phylogeny.
 */

import { describe, expect, it } from "vitest";
import mod from "./additive-phylogeny";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

type WeightedTree = {
    adjacency: Map<string, Array<{ to: string; weight: number }>>;
    labels: Map<string, string>;
};

/** Read the final frame back as a weighted tree. */
function readFinalTree(frames: VisualFrame[]): WeightedTree {
    const last = frames[frames.length - 1] as VisualFrame;
    const adjacency = new Map<string, Array<{ to: string; weight: number }>>();
    const labels = new Map<string, string>();
    for (const entity of last.entities) {
        adjacency.set(entity.id, []);
        labels.set(entity.id, entity.label);
    }
    for (const edge of last.edges) {
        const weight = Number(edge.label);
        adjacency.get(edge.sourceId)?.push({ to: edge.targetId, weight });
        adjacency.get(edge.targetId)?.push({ to: edge.sourceId, weight });
    }
    return { adjacency, labels };
}

function pathDistance(tree: WeightedTree, from: string, to: string): number {
    const distance = new Map<string, number>([[from, 0]]);
    const queue = [from];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        if (current === to) break;
        for (const entry of tree.adjacency.get(current) ?? []) {
            if (!distance.has(entry.to)) {
                distance.set(entry.to, (distance.get(current) ?? 0) + entry.weight);
                queue.push(entry.to);
            }
        }
    }
    return distance.get(to) ?? Number.NaN;
}

function nodeForTaxon(tree: WeightedTree, taxon: string): string {
    for (const [id, label] of tree.labels) {
        if (label === taxon) return id;
    }
    throw new Error(`missing taxon ${taxon}`);
}

function matrixFromEdges(taxa: string[], edges: Array<[string, string, number]>): number[][] {
    const adjacency = new Map<string, Array<{ to: string; weight: number }>>();
    const nodes = new Set<string>();
    for (const [a, b, w] of edges) {
        nodes.add(a);
        nodes.add(b);
        const listA = adjacency.get(a) ?? [];
        listA.push({ to: b, weight: w });
        adjacency.set(a, listA);
        const listB = adjacency.get(b) ?? [];
        listB.push({ to: a, weight: w });
        adjacency.set(b, listB);
    }
    const distance = (from: string, to: string): number => {
        const dist = new Map<string, number>([[from, 0]]);
        const queue = [from];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const entry of adjacency.get(current) ?? []) {
                if (!dist.has(entry.to)) {
                    dist.set(entry.to, (dist.get(current) ?? 0) + entry.weight);
                    queue.push(entry.to);
                }
            }
        }
        return dist.get(to) ?? 0;
    };
    return taxa.map((a) => taxa.map((b) => distance(a, b)));
}

function verifyReconstruction(matrix: number[][], taxa: string[]): void {
    const frames = [...mod.run({ matrix, taxa })];
    checkFrames(frames);
    const tree = readFinalTree(frames);
    for (let a = 0; a < taxa.length; a += 1) {
        for (let b = a + 1; b < taxa.length; b += 1) {
            const got = pathDistance(
                tree,
                nodeForTaxon(tree, taxa[a] as string),
                nodeForTaxon(tree, taxa[b] as string),
            );
            expect(got).toBeCloseTo(matrix[a]?.[b] ?? 0, 8);
        }
    }
}

describe("Additive Phylogeny", () => {
    it("matches the input distances on the default matrix", () => {
        const input = mod.defaultInput as { matrix: number[][]; taxa: string[] };
        verifyReconstruction(input.matrix, input.taxa);
    });

    it("reconstructs the unique tree behind a five-taxon additive matrix", () => {
        const taxa = ["A", "B", "C", "D", "E"];
        const matrix = matrixFromEdges(taxa, [
            ["A", "X", 1],
            ["B", "X", 2],
            ["X", "Y", 3],
            ["C", "Y", 4],
            ["Y", "Z", 5],
            ["D", "Z", 2],
            ["Z", "E", 1],
        ]);
        verifyReconstruction(matrix, taxa);
    });

    it("reconstructs a star metric", () => {
        const taxa = ["P", "Q", "R", "S"];
        const matrix = matrixFromEdges(taxa, [
            ["P", "O", 1],
            ["Q", "O", 2],
            ["R", "O", 3],
            ["S", "O", 4],
        ]);
        verifyReconstruction(matrix, taxa);
    });

    it("handles a single taxon and an empty matrix", () => {
        const single = [...mod.run({ matrix: [[0]], taxa: ["A"] })];
        checkFrames(single);
        expect(single[single.length - 1]?.meta["edges"]).toBe(0);
        const empty = [...mod.run({ matrix: [], taxa: [] })];
        checkFrames(empty);
        expect(empty[empty.length - 1]?.meta["taxa"]).toBe(0);
    });

    it("references every pseudocode line on the default input", () => {
        const referenced = new Set(
            [...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        const strip = (frames: VisualFrame[]): string =>
            JSON.stringify(
                frames.map((frame) => ({
                    entities: frame.entities.map((entity) => [entity.id, entity.label]),
                    edges: frame.edges.map((edge) => [edge.sourceId, edge.targetId, edge.label]),
                })),
            );
        expect(strip(first)).toBe(strip(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
