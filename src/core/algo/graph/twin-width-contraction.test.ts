/**
 * twin-width-contraction.test.ts - Exact brute-force twin-width oracle,
 * sequence replay, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./twin-width-contraction";

type Adj = Record<string, string[]>;

function normalize(adjacency: Adj): { vertices: string[]; matrix: number[][] } {
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const index = new Map(vertices.map((vertex, i) => [vertex, i] as const));
    const matrix = vertices.map(() => new Array<number>(vertices.length).fill(0));
    for (const [source, neighbors] of Object.entries(adjacency)) {
        const i = index.get(source);
        if (i === undefined) continue;
        for (const raw of neighbors) {
            const j = index.get(String(raw));
            if (j === undefined || i === j) continue;
            matrix[i][j] = 1;
            matrix[j][i] = 1;
        }
    }
    return { vertices, matrix };
}

/** Enumerate every contraction sequence and return the minimum max red degree. */
function bruteForceTwinWidth(adjacency: Adj): number {
    const { matrix } = normalize(adjacency);
    const n = matrix.length;
    if (n <= 1) return 0;

    const search = (groups: number[][], states: number[][]): number => {
        const g = groups.length;
        let current = 0;
        for (let i = 0; i < g; i += 1) {
            let red = 0;
            for (let j = 0; j < g; j += 1) if (i !== j && states[i][j] === 2) red += 1;
            current = Math.max(current, red);
        }
        if (g === 1) return current;

        let best = Number.POSITIVE_INFINITY;
        for (let i = 0; i < g; i += 1) {
            for (let j = i + 1; j < g; j += 1) {
                const kept = groups.filter((_group, k) => k !== j);
                const keptStates = kept.map((_group, a) => {
                    const oldA = a < j ? a : a + 1;
                    return kept.map((_other, b) => {
                        const oldB = b < j ? b : b + 1;
                        if (oldA === i) {
                            const left = states[i][oldB];
                            const right = states[j][oldB];
                            return left === right ? left : 2;
                        }
                        if (oldB === i) {
                            const left = states[oldA][i];
                            const right = states[oldA][j];
                            return left === right ? left : 2;
                        }
                        return states[oldA][oldB];
                    });
                });
                best = Math.min(best, search(kept, keptStates));
            }
        }
        return Math.max(current, best);
    };

    const groups = matrix.map((_row, i) => [i]);
    return search(
        groups,
        matrix.map((row) => [...row]),
    );
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

const GRAPHS: Adj[] = [
    (mod.defaultInput as { graph: Adj }).graph,
    {
        A: ["B", "C", "D", "E"],
        B: ["A", "C", "D", "E"],
        C: ["A", "B", "D", "E"],
        D: ["A", "B", "C", "E"],
        E: ["A", "B", "C", "D"],
    },
    { A: [], B: [], C: [] },
    { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] },
];

describe("Twin-Width Contraction", () => {
    it("reports a valid upper bound on the exact twin-width", () => {
        for (const adjacency of GRAPHS) {
            const frames = [...mod.run({ graph: adjacency })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            const reported = Number(final?.["twinWidth"]);
            const exact = bruteForceTwinWidth(adjacency);
            expect(reported).toBeGreaterThanOrEqual(exact);
        }
    });

    it("agrees with the exact value on complete and empty graphs", () => {
        const complete: Adj = {
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C"],
        };
        for (const adjacency of [complete, { A: [], B: [], C: [], D: [] }]) {
            const frames = [...mod.run({ graph: adjacency })];
            expect(frames[frames.length - 1]?.meta["twinWidth"]).toBe(0);
            expect(bruteForceTwinWidth(adjacency)).toBe(0);
        }
    });

    it("replays its own sequence to the same red degrees", () => {
        const adjacency = (mod.defaultInput as { graph: Adj }).graph;
        const { vertices } = normalize(adjacency);
        const frames = [...mod.run({ graph: adjacency })];
        const final = frames[frames.length - 1]?.meta;
        const sequence = final?.["sequence"] as Array<[string, string]>;
        const recorded = final?.["redDegrees"] as number[];
        const states = new Map<string, number>();
        const key = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
        const get = (a: string, b: string): number => states.get(key(a, b)) ?? 0;
        for (const [source, neighbors] of Object.entries(adjacency)) {
            for (const raw of neighbors) {
                const target = String(raw);
                if (source < target) states.set(key(source, target), 1);
            }
        }
        let active = [...vertices];
        let maxRed = 0;
        sequence.forEach(([u, v], index) => {
            for (const w of active) {
                if (w === u || w === v) continue;
                const left = get(u, w);
                const right = get(v, w);
                states.set(key(u, w), left === right ? left : 2);
            }
            active = active.filter((vertex) => vertex !== v);
            let local = 0;
            for (const a of active) {
                let red = 0;
                for (const b of active) if (a !== b && get(a, b) === 2) red += 1;
                local = Math.max(local, red);
            }
            maxRed = Math.max(maxRed, local);
            expect(local).toBe(recorded[index]);
        });
        expect(maxRed).toBe(final?.["twinWidth"]);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1)
            expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
