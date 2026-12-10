import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import strongBridges from "./strong-bridges";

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

/** Independent oracle: reachability closure, then count equivalence classes. */
function referenceStrongBridges(vertices: string[], edges: Array<[string, string]>): Set<string> {
    const index = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;

    const sccCount = (skip: number): number => {
        const reach = Array.from({ length: n }, (_, i) =>
            Array.from({ length: n }, (_, j) => i === j),
        );
        edges.forEach(([from, to], k) => {
            if (k === skip) {
                return;
            }
            const i = index.get(from) as number;
            const j = index.get(to) as number;
            reach[i]![j] = true;
        });
        for (let k = 0; k < n; k += 1) {
            for (let i = 0; i < n; i += 1) {
                for (let j = 0; j < n; j += 1) {
                    if (reach[i]![k] && reach[k]![j]) {
                        reach[i]![j] = true;
                    }
                }
            }
        }
        const component = Array<number>(n).fill(-1);
        let count = 0;
        for (let i = 0; i < n; i += 1) {
            if (component[i] !== -1) {
                continue;
            }
            component[i] = count;
            for (let j = 0; j < n; j += 1) {
                if (reach[i]![j] && reach[j]![i]) {
                    component[j] = count;
                }
            }
            count += 1;
        }
        return count;
    };

    const base = sccCount(-1);
    const result = new Set<string>();
    edges.forEach(([from, to], k) => {
        if (sccCount(k) > base) {
            result.add(`edge-${from}-${to}`);
        }
    });
    return result;
}

function collect(input: unknown): VisualFrame[] {
    return [...strongBridges.run(input)];
}

function graphOf(input: unknown): Record<string, string[]> {
    return (input as { graph: Record<string, string[]> }).graph;
}

describe("Strong Bridges", () => {
    it("matches an independent reachability oracle", () => {
        const graph = graphOf(strongBridges.defaultInput);
        const vertices = [
            ...new Set([...Object.keys(graph), ...Object.values(graph).flat()]),
        ].sort();
        const edges: Array<[string, string]> = [];
        for (const [from, targets] of Object.entries(graph)) {
            for (const to of targets) {
                edges.push([from, to]);
            }
        }
        const expected = referenceStrongBridges(vertices, edges);
        const frames = collect(strongBridges.defaultInput);
        const last = frames[frames.length - 1];
        const reported = new Set((last?.meta.strongBridges as string[] | undefined) ?? []);
        expect(reported).toEqual(expected);
    });

    it("agrees with the oracle on several small graphs", () => {
        const graphs: Array<Record<string, string[]>> = [
            { A: ["B"], B: ["C"], C: ["A"] },
            { A: ["B", "C"], B: ["C"], C: ["A"] },
            { A: ["B"], B: ["A", "C"], C: ["B"] },
            { A: ["B", "C"], B: ["D"], C: ["D"], D: ["A"] },
        ];
        for (const graph of graphs) {
            const vertices = [
                ...new Set([...Object.keys(graph), ...Object.values(graph).flat()]),
            ].sort();
            const edges: Array<[string, string]> = [];
            for (const [from, targets] of Object.entries(graph)) {
                for (const to of targets) {
                    edges.push([from, to]);
                }
            }
            const expected = referenceStrongBridges(vertices, edges);
            const frames = collect({ graph });
            const last = frames[frames.length - 1];
            const reported = new Set((last?.meta.strongBridges as string[] | undefined) ?? []);
            expect(reported).toEqual(expected);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(strongBridges.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(strongBridges.pseudocode!.length);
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
        expect(lines.size).toBe(strongBridges.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(strongBridges.defaultInput).length;
        expect(count).toBeLessThan(500);
        expect(JSON.stringify(collect(strongBridges.defaultInput))).toBe(
            JSON.stringify(collect(strongBridges.defaultInput)),
        );
    });
});
