import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import firefighter from "./firefighter-greedy";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

type Graph = Record<string, string[]>;

function labelsOf(graph: Graph): string[] {
    return [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
}

function adjacencyOf(graph: Graph): Map<string, Set<string>> {
    const adj = new Map<string, Set<string>>();
    for (const label of labelsOf(graph)) {
        adj.set(label, new Set());
    }
    for (const [from, targets] of Object.entries(graph)) {
        for (const to of targets) {
            if (from !== to) {
                adj.get(from)?.add(to);
                adj.get(to)?.add(from);
            }
        }
    }
    return adj;
}

/** Independent replay of the fire process for a given protection order. */
function simulate(graph: Graph, start: string, order: string[]): Set<string> {
    const adj = adjacencyOf(graph);
    const burning = new Set<string>([start]);
    const protectedSet = new Set<string>();
    for (const vertex of order) {
        if (!burning.has(vertex)) {
            protectedSet.add(vertex);
        }
        const front = [...burning]
            .flatMap((v) => [...(adj.get(v) ?? [])])
            .filter((v) => !burning.has(v) && !protectedSet.has(v));
        for (const v of front) {
            burning.add(v);
        }
    }
    for (;;) {
        const front = [...burning]
            .flatMap((v) => [...(adj.get(v) ?? [])])
            .filter((v) => !burning.has(v) && !protectedSet.has(v));
        if (front.length === 0) {
            break;
        }
        for (const v of front) {
            burning.add(v);
        }
    }
    return burning;
}

/** Exhaustive optimal play on a small graph, memoized over (burning, protected). */
function optimalSaved(graph: Graph, start: string): number {
    const labels = labelsOf(graph);
    const n = labels.length;
    const index = new Map(labels.map((v, i) => [v, i]));
    const adjMask = labels.map((v) =>
        [...(adjacencyOf(graph).get(v) ?? [])].reduce(
            (mask, w) => mask | (1 << (index.get(w) as number)),
            0,
        ),
    );
    const memo = new Map<string, number>();
    const rec = (burning: number, protectedMask: number): number => {
        const key = `${burning}:${protectedMask}`;
        const cached = memo.get(key);
        if (cached !== undefined) {
            return cached;
        }
        const front: number[] = [];
        for (let v = 0; v < n; v += 1) {
            const bit = 1 << v;
            if ((burning & bit) !== 0 || (protectedMask & bit) !== 0) {
                continue;
            }
            if ((adjMask[v] as number) & burning) {
                front.push(v);
            }
        }
        if (front.length === 0) {
            let burned = 0;
            for (let v = 0; v < n; v += 1) {
                if ((burning & (1 << v)) !== 0) {
                    burned += 1;
                }
            }
            return n - burned;
        }
        let best = 0;
        for (const chosen of front) {
            let nextBurning = burning;
            for (const v of front) {
                if (v !== chosen) {
                    nextBurning |= 1 << v;
                }
            }
            best = Math.max(best, rec(nextBurning, protectedMask | (1 << chosen)));
        }
        memo.set(key, best);
        return best;
    };
    return rec(1 << (index.get(start) as number), 0);
}

function collect(input: unknown): VisualFrame[] {
    return [...firefighter.run(input)];
}

describe("Firefighter Containment", () => {
    it("replays its own protection order in an independent simulation", () => {
        const input = firefighter.defaultInput as { graph: Graph; start: string };
        const frames = collect(firefighter.defaultInput);
        const last = frames[frames.length - 1];
        const order = last?.meta.protectedOrder as string[];
        const expected = simulate(input.graph, input.start, order);
        expect(new Set(last?.meta.burned as string[])).toEqual(expected);
    });

    it("never burns a protected vertex and burns the whole component without protection", () => {
        const input = firefighter.defaultInput as { graph: Graph; start: string };
        const last = collect(firefighter.defaultInput).at(-1);
        const burned = new Set(last?.meta.burned as string[]);
        for (const vertex of last?.meta.protected as string[]) {
            expect(burned.has(vertex)).toBe(false);
        }

        const adj = adjacencyOf(input.graph);
        const component = new Set<string>([input.start]);
        const queue = [input.start];
        while (queue.length > 0) {
            const v = queue.shift() as string;
            for (const w of adj.get(v) ?? []) {
                if (!component.has(w)) {
                    component.add(w);
                    queue.push(w);
                }
            }
        }
        expect(simulate(input.graph, input.start, [])).toEqual(component);
    });

    it("never saves more than optimal play", () => {
        const input = firefighter.defaultInput as { graph: Graph; start: string };
        const last = collect(firefighter.defaultInput).at(-1);
        const greedy = last?.meta.saved as number;
        const optimal = optimalSaved(input.graph, input.start);
        expect(greedy).toBeGreaterThanOrEqual(0);
        expect(greedy).toBeLessThanOrEqual(optimal);
        expect(optimal).toBeGreaterThan(0);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(firefighter.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(firefighter.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(firefighter.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(firefighter.defaultInput).length;
        expect(count).toBeLessThan(500);
        expect(JSON.stringify(collect(firefighter.defaultInput))).toBe(
            JSON.stringify(collect(firefighter.defaultInput)),
        );
    });
});
