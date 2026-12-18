/**
 * cop-number.test.ts - Independent full-scan attractor oracle, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./cop-number";
import type { VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

function setup(adjacency: Adjacency): { n: number; closed: number[][] } {
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = Math.min(8, vertices.length);
    const index = new Map(vertices.slice(0, n).map((v, i) => [v, i]));
    const neighbors: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const to of targets) {
            if (from === to || !index.has(from) || !index.has(to)) continue;
            const i = index.get(from) as number;
            const j = index.get(to) as number;
            neighbors[i]?.add(j);
            neighbors[j]?.add(i);
        }
    }
    return { n, closed: neighbors.map((set, v) => [v, ...[...set].sort((a, b) => a - b)]) };
}

function multisets(n: number, k: number): number[][] {
    const out: number[][] = [];
    const current: number[] = [];
    const walk = (start: number): void => {
        if (current.length === k) {
            out.push([...current]);
            return;
        }
        for (let value = start; value < n; value += 1) {
            current.push(value);
            walk(value);
            current.pop();
        }
    };
    walk(0);
    return out;
}

function oracleCopNumber(adjacency: Adjacency): number {
    const { n, closed } = setup(adjacency);
    if (n === 0) return 0;
    for (let k = 1; k <= n; k += 1) {
        const tuples = multisets(n, k);
        const tupleIndex = new Map<string, number>();
        tuples.forEach((tuple, i) => tupleIndex.set(tuple.join(","), i));
        const stateCount = tuples.length * n * 2;
        const index = (ti: number, robber: number, turn: number): number =>
            (ti * n + robber) * 2 + turn;
        const successors: number[][] = Array.from({ length: stateCount }, () => []);

        for (let ti = 0; ti < tuples.length; ti += 1) {
            let moves: number[][] = [[]];
            for (const position of tuples[ti] ?? []) {
                const next: number[][] = [];
                for (const prefix of moves)
                    for (const target of closed[position] ?? [position])
                        next.push([...prefix, target]);
                moves = next;
            }
            const moveIndices = moves.map(
                (move) => tupleIndex.get([...move].sort((a, b) => a - b).join(",")) as number,
            );
            for (let robber = 0; robber < n; robber += 1) {
                for (const moveIndex of moveIndices)
                    successors[index(ti, robber, 0)]?.push(index(moveIndex, robber, 1));
                for (const next of closed[robber] ?? [robber])
                    successors[index(ti, robber, 1)]?.push(index(ti, next, 0));
            }
        }

        const winning: boolean[] = new Array<boolean>(stateCount).fill(false);
        for (let ti = 0; ti < tuples.length; ti += 1) {
            for (const position of tuples[ti] ?? []) {
                winning[index(ti, position, 0)] = true;
                winning[index(ti, position, 1)] = true;
            }
        }
        let changed = true;
        while (changed) {
            changed = false;
            for (let state = 0; state < stateCount; state += 1) {
                if (winning[state]) continue;
                const turn = state % 2;
                const next = successors[state] ?? [];
                const wins =
                    turn === 0 ? next.some((s) => winning[s]) : next.every((s) => winning[s]);
                if (wins) {
                    winning[state] = true;
                    changed = true;
                }
            }
        }

        for (let ti = 0; ti < tuples.length; ti += 1) {
            let covers = true;
            for (let robber = 0; robber < n; robber += 1) {
                if (!winning[index(ti, robber, 0)]) {
                    covers = false;
                    break;
                }
            }
            if (covers) return k;
        }
    }
    return n;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Cop Number", () => {
    it("matches an independent full-scan attractor oracle", () => {
        const graphs: Adjacency[] = [
            (mod.defaultInput as { graph: Adjacency }).graph,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B"], B: ["A", "C", "D", "E"], C: ["B"], D: ["B"], E: ["B"] },
            { A: ["D", "E"], B: ["D", "E"], C: ["D", "E"], D: ["A", "B", "C"], E: ["A", "B", "C"] },
            {
                A: ["B", "C"],
                B: ["A", "C"],
                C: ["A", "B"],
                D: ["E", "F"],
                E: ["D", "F"],
                F: ["D", "E"],
            },
            { A: [] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            expect(Number(frames.at(-1)?.meta["copNumber"])).toBe(oracleCopNumber(graph));
        }
    });

    it("agrees with known values", () => {
        const path = collect({ graph: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] } });
        expect(Number(path.at(-1)?.meta["copNumber"])).toBe(1);
        const cycle = collect({
            graph: { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
        });
        expect(Number(cycle.at(-1)?.meta["copNumber"])).toBe(2);
        const complete = collect({ graph: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] } });
        expect(Number(complete.at(-1)?.meta["copNumber"])).toBe(1);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
