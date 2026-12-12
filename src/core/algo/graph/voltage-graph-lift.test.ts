import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import voltageGraphLift from "./voltage-graph-lift";

const VALID_STATES = new Set([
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

/** Independent oracle: build every copy of the lift and count components. */
function referenceComponents(
    vertices: string[],
    edges: Array<[string, string, number]>,
    m: number,
): number {
    const normalized = (value: number): number => ((value % m) + m) % m;
    const adjacency = new Map<string, string[]>();
    for (const v of vertices) {
        for (let k = 0; k < m; k += 1) {
            adjacency.set(`${v}@${k}`, []);
        }
    }
    for (const [u, v, voltage] of edges) {
        if (!vertices.includes(u) || !vertices.includes(v)) {
            continue;
        }
        for (let k = 0; k < m; k += 1) {
            const a = `${u}@${k}`;
            const b = `${v}@${normalized(k + voltage)}`;
            adjacency.get(a)?.push(b);
            adjacency.get(b)?.push(a);
        }
    }
    const seen = new Set<string>();
    let components = 0;
    for (const start of adjacency.keys()) {
        if (seen.has(start)) {
            continue;
        }
        components += 1;
        seen.add(start);
        const stack = [start];
        while (stack.length > 0) {
            const current = stack.pop() as string;
            for (const next of adjacency.get(current) ?? []) {
                if (!seen.has(next)) {
                    seen.add(next);
                    stack.push(next);
                }
            }
        }
    }
    return components;
}

function collect(input: unknown): VisualFrame[] {
    return [...voltageGraphLift.run(input)];
}

describe("Voltage Graph Lift", () => {
    it("matches an explicit breadth-first count of the lifted graph", () => {
        let seed = 424242;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 2 + (rand() % 4);
            const m = 2 + (rand() % 4);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const edges: Array<[string, string, number]> = [];
            for (let u = 0; u < n; u += 1) {
                for (let v = u + 1; v < n; v += 1) {
                    if (rand() % 2 === 0) {
                        edges.push([vertices[u] as string, vertices[v] as string, rand() % m]);
                    }
                }
            }
            const frames = collect({ vertices, edges, groupSize: m });
            const last = frames[frames.length - 1];
            expect(last?.meta.components).toBe(referenceComponents(vertices, edges, m));
        }
    });

    it("recovers the bipartite double cover when m = 2 and every voltage is 1", () => {
        const vertices = ["A", "B", "C"];
        const edges: Array<[string, string, number]> = [
            ["A", "B", 1],
            ["B", "C", 1],
            ["C", "A", 1],
        ];
        const frames = collect({ vertices, edges, groupSize: 2 });
        const last = frames[frames.length - 1];
        // An odd cycle lifts to one connected double cover; an even cycle to two.
        expect(last?.meta.components).toBe(1);
        for (const edge of last?.edges ?? []) {
            const [, from] = edge.sourceId.split("@");
            const [, to] = edge.targetId.split("@");
            expect(from).not.toBe(to);
        }
    });

    it("keeps every lifted edge consistent with its voltage", () => {
        const frames = collect(voltageGraphLift.defaultInput);
        const last = frames[frames.length - 1];
        const m = (voltageGraphLift.defaultInput as { groupSize: number }).groupSize;
        const ids = new Set(last?.entities.map((entity) => entity.id));
        for (const edge of last?.edges ?? []) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            const [, from] = edge.sourceId.split("@");
            const [, to] = edge.targetId.split("@");
            expect((((Number(to) - Number(from)) % m) + m) % m).toBe(Number(edge.label));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(voltageGraphLift.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(voltageGraphLift.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID_STATES.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID_STATES.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(voltageGraphLift.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(voltageGraphLift.defaultInput).length;
        expect(count).toBeLessThan(20000);
        expect(JSON.stringify(collect(voltageGraphLift.defaultInput))).toBe(
            JSON.stringify(collect(voltageGraphLift.defaultInput)),
        );
    });
});
