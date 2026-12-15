/**
 * quartet-puzzling.test.ts – Structural checks of the assembled tree plus an
 * independent quartet-score oracle computed from the final edges.
 */

import { describe, expect, it } from "vitest";
import mod from "./quartet-puzzling";

const TAXA = ["A", "B", "C", "D", "E"];
const DISTANCES: Record<string, Record<string, number>> = {
    A: { A: 0, B: 2, C: 3, D: 4, E: 4 },
    B: { A: 2, B: 0, C: 3, D: 4, E: 4 },
    C: { A: 3, B: 3, C: 0, D: 3, E: 3 },
    D: { A: 4, B: 4, C: 3, D: 0, E: 2 },
    E: { A: 4, B: 4, C: 3, D: 2, E: 0 },
};

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function canonical(a: string, b: string, c: string, d: string): string | null {
    const pair = (x: string, y: string) => [x, y].sort().join("");
    const p1 = DISTANCES[a]?.[b]! + DISTANCES[c]?.[d]!;
    const p2 = DISTANCES[a]?.[c]! + DISTANCES[b]?.[d]!;
    const p3 = DISTANCES[a]?.[d]! + DISTANCES[b]?.[c]!;
    const min = Math.min(p1, p2, p3);
    const options: string[] = [];
    if (p1 === min) options.push([pair(a, b), pair(c, d)].sort().join("|"));
    if (p2 === min) options.push([pair(a, c), pair(b, d)].sort().join("|"));
    if (p3 === min) options.push([pair(a, d), pair(b, c)].sort().join("|"));
    return options.length === 1 ? options[0]! : null;
}

function parseTree(text: string): Map<string, Set<string>> {
    const adjacency = new Map<string, Set<string>>();
    for (const entry of text.split(";").filter(Boolean)) {
        const [u, v] = entry.split("-") as [string, string];
        if (!adjacency.has(u)) adjacency.set(u, new Set());
        if (!adjacency.has(v)) adjacency.set(v, new Set());
        adjacency.get(u)!.add(v);
        adjacency.get(v)!.add(u);
    }
    return adjacency;
}

function treeDistances(adjacency: Map<string, Set<string>>): Map<string, Map<string, number>> {
    const result = new Map<string, Map<string, number>>();
    for (const source of adjacency.keys()) {
        const row = new Map<string, number>([[source, 0]]);
        const queue = [source];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const next of adjacency.get(current) ?? []) {
                if (row.has(next)) continue;
                row.set(next, (row.get(current) ?? 0) + 1);
                queue.push(next);
            }
        }
        result.set(source, row);
    }
    return result;
}

function oracleScore(adjacency: Map<string, Set<string>>): number {
    const distances = treeDistances(adjacency);
    const dist = (a: string, b: string): number => distances.get(a)?.get(b) ?? 0;
    let score = 0;
    for (let i = 0; i < TAXA.length; i += 1) {
        for (let j = i + 1; j < TAXA.length; j += 1) {
            for (let k = j + 1; k < TAXA.length; k += 1) {
                for (let l = k + 1; l < TAXA.length; l += 1) {
                    const quartet = [TAXA[i], TAXA[j], TAXA[k], TAXA[l]] as [string, string, string, string];
                    const expected = canonical(...quartet);
                    if (!expected) continue;
                    const [a, b, c, d] = quartet;
                    const s1 = dist(a, b) + dist(c, d);
                    const s2 = dist(a, c) + dist(b, d);
                    const s3 = dist(a, d) + dist(b, c);
                    const min = Math.min(s1, s2, s3);
                    const pair = (x: string, y: string) => [x, y].sort().join("");
                    const options: string[] = [];
                    if (s1 === min) options.push([pair(a, b), pair(c, d)].sort().join("|"));
                    if (s2 === min) options.push([pair(a, c), pair(b, d)].sort().join("|"));
                    if (s3 === min) options.push([pair(a, d), pair(b, c)].sort().join("|"));
                    if (options.length === 1 && options[0] === expected) score += 1;
                }
            }
        }
    }
    return score;
}

describe("Quartet Puzzling", () => {
    it("emits well-formed tree frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(8);
        const lines = mod.pseudocode!.length;
        const referenced = new Set<number>();
        for (const [index, frame] of frames.entries()) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("assembles a connected acyclic tree on every taxon as a leaf", () => {
        const final = framesOf(mod.defaultInput).at(-1)!;
        const adjacency = parseTree(String(final.meta.treeEdges));
        const nodes = [...adjacency.keys()];
        let edges = 0;
        for (const neighbors of adjacency.values()) edges += neighbors.size;
        edges /= 2;
        expect(edges).toBe(nodes.length - 1);

        const seen = new Set<string>();
        const queue = [nodes[0] as string];
        seen.add(nodes[0] as string);
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const next of adjacency.get(current) ?? []) {
                if (seen.has(next)) continue;
                seen.add(next);
                queue.push(next);
            }
        }
        expect(seen.size).toBe(nodes.length);
        for (const taxon of TAXA) {
            expect(adjacency.has(taxon)).toBe(true);
            expect(adjacency.get(taxon)!.size).toBe(1);
        }
    });

    it("reports the independently computed quartet score", () => {
        const final = framesOf(mod.defaultInput).at(-1)!;
        const adjacency = parseTree(String(final.meta.treeEdges));
        const expected = oracleScore(adjacency);
        expect(final.meta.score).toBe(expected);
        expect(expected).toBeGreaterThanOrEqual(0);
        expect(expected).toBeLessThanOrEqual(final.meta.total as number);
    });

    it("terminates and is deterministic", () => {
        const first = framesOf(mod.defaultInput);
        const second = framesOf(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
