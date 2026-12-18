/**
 * ptolemaic-recognition.test.ts - Independent chordal-plus-gem-free oracle,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ptolemaic-recognition";

type Adjacency = Record<string, string[]>;

function hasEdge(adjacency: Adjacency, a: string, b: string): boolean {
    return (
        (adjacency[a] ?? []).map(String).includes(b) || (adjacency[b] ?? []).map(String).includes(a)
    );
}

/** Chordality by maximum cardinality search and a perfect elimination check. */
function isChordal(adjacency: Adjacency): boolean {
    const vertices = Object.keys(adjacency).sort();
    const weight = new Map(vertices.map((vertex) => [vertex, 0]));
    const remaining = new Set(vertices);
    const selected: string[] = [];
    while (remaining.size > 0) {
        let best: string | null = null;
        for (const vertex of remaining) {
            if (best === null || (weight.get(vertex) ?? 0) > (weight.get(best) ?? 0)) {
                best = vertex;
            }
        }
        if (best === null) {
            break;
        }
        selected.push(best);
        remaining.delete(best);
        for (const raw of adjacency[best] ?? []) {
            const neighbor = String(raw);
            if (remaining.has(neighbor)) {
                weight.set(neighbor, (weight.get(neighbor) ?? 0) + 1);
            }
        }
    }
    const peo = [...selected].reverse();
    const position = new Map(peo.map((vertex, index) => [vertex, index] as const));
    for (const vertex of peo) {
        const later = (adjacency[vertex] ?? [])
            .map(String)
            .filter((neighbor) => (position.get(neighbor) ?? -1) > (position.get(vertex) ?? 0));
        for (let i = 0; i < later.length; i += 1) {
            for (let j = i + 1; j < later.length; j += 1) {
                if (!hasEdge(adjacency, later[i]!, later[j]!)) {
                    return false;
                }
            }
        }
    }
    return true;
}

/** A gem is K1 joined to a P4; detect it on every five-vertex subset. */
function hasGem(adjacency: Adjacency): boolean {
    const vertices = Object.keys(adjacency).sort();
    const n = vertices.length;
    for (let a = 0; a < n; a += 1) {
        for (let b = a + 1; b < n; b += 1) {
            for (let c = b + 1; c < n; c += 1) {
                for (let d = c + 1; d < n; d += 1) {
                    for (let e = d + 1; e < n; e += 1) {
                        const subset = [
                            vertices[a]!,
                            vertices[b]!,
                            vertices[c]!,
                            vertices[d]!,
                            vertices[e]!,
                        ];
                        const degree = new Map(subset.map((v) => [v, 0]));
                        let edges = 0;
                        for (let i = 0; i < subset.length; i += 1) {
                            for (let j = i + 1; j < subset.length; j += 1) {
                                if (hasEdge(adjacency, subset[i]!, subset[j]!)) {
                                    edges += 1;
                                    degree.set(subset[i]!, (degree.get(subset[i]!) ?? 0) + 1);
                                    degree.set(subset[j]!, (degree.get(subset[j]!) ?? 0) + 1);
                                }
                            }
                        }
                        const universal = subset.find((v) => degree.get(v) === 4);
                        if (!universal) {
                            continue;
                        }
                        const rest = subset.filter((v) => v !== universal);
                        const restEdges = rest.reduce(
                            (acc, v) =>
                                acc + rest.filter((w) => v < w && hasEdge(adjacency, v, w)).length,
                            0,
                        );
                        const restMaxDegree = Math.max(
                            ...rest.map((v) => rest.filter((w) => hasEdge(adjacency, v, w)).length),
                        );
                        // P4 has 3 edges, maximum degree 2, and is connected.
                        const connected = (() => {
                            const seen = new Set<string>([rest[0]!]);
                            const queue = [rest[0]!];
                            while (queue.length > 0) {
                                const current = queue.shift();
                                if (current === undefined) {
                                    continue;
                                }
                                for (const next of rest) {
                                    if (!seen.has(next) && hasEdge(adjacency, current, next)) {
                                        seen.add(next);
                                        queue.push(next);
                                    }
                                }
                            }
                            return seen.size === rest.length;
                        })();
                        if (restEdges === 3 && restMaxDegree === 2 && connected) {
                            return true;
                        }
                    }
                }
            }
        }
    }
    return false;
}

function oracle(adjacency: Adjacency): boolean {
    return isChordal(adjacency) && !hasGem(adjacency);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("Ptolemaic Graph Recognition", () => {
    it("matches the chordal-and-gem-free oracle", () => {
        const gem = {
            U: ["A", "B", "C", "D"],
            A: ["U", "B"],
            B: ["U", "A", "C"],
            C: ["U", "B", "D"],
            D: ["U", "C"],
        };
        const house = {
            A: ["B", "D"],
            B: ["A", "C", "R"],
            C: ["B", "D", "R"],
            D: ["A", "C"],
            R: ["B", "C"],
        };
        const cases: Adjacency[] = [
            (mod.defaultInput as { adjacency: Adjacency }).adjacency,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] },
            { A: ["B", "C", "D", "E"], B: ["A"], C: ["A"], D: ["A"], E: ["A"] },
            gem,
            house,
        ];
        for (const adjacency of cases) {
            const frames = [...mod.run({ adjacency })];
            const final = frames[frames.length - 1];
            expect(final?.meta["ptolemaic"]).toBe(oracle(adjacency));
        }
    });

    it("emits well-formed deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(1000);
    });
});
