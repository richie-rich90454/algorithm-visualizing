/**
 * galled-tree.test.ts - Independent biconnected-component oracle, frame shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./galled-tree";

interface NetworkNode {
    id: string;
    parent?: string | null;
}

interface Reticulation {
    from: string;
    to: string;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/**
 * Independent oracle: build the underlying undirected multigraph and check
 * that every biconnected component contains at most one reticulation edge.
 */
function oracle(nodes: NetworkNode[], reticulations: Reticulation[]): boolean {
    interface EdgeRef {
        id: number;
        to: string;
        reticulation: boolean;
    }
    const adjacency = new Map<string, EdgeRef[]>();
    for (const node of nodes) adjacency.set(node.id, []);
    let nextEdge = 0;
    const label = new Map<number, boolean>();
    const addEdge = (a: string, b: string, reticulation: boolean) => {
        if (!adjacency.has(a) || !adjacency.has(b)) return;
        const id = nextEdge++;
        label.set(id, reticulation);
        adjacency.get(a)!.push({ id, to: b, reticulation });
        adjacency.get(b)!.push({ id, to: a, reticulation });
    };
    for (const node of nodes) {
        if (node.parent) addEdge(node.parent, node.id, false);
    }
    for (const reticulation of reticulations) addEdge(reticulation.from, reticulation.to, true);

    const discovery = new Map<string, number>();
    const low = new Map<string, number>();
    const edgeStack: number[] = [];
    const components: number[][] = [];
    let counter = 0;

    const walk = (vertex: string, parentEdge: number | null) => {
        discovery.set(vertex, counter);
        low.set(vertex, counter);
        counter += 1;
        for (const edge of adjacency.get(vertex) ?? []) {
            if (edge.id === parentEdge) continue;
            if (!discovery.has(edge.to)) {
                edgeStack.push(edge.id);
                walk(edge.to, edge.id);
                low.set(vertex, Math.min(low.get(vertex)!, low.get(edge.to)!));
                if (low.get(edge.to)! >= discovery.get(vertex)!) {
                    const component: number[] = [];
                    while (edgeStack.length > 0) {
                        const popped = edgeStack.pop()!;
                        component.push(popped);
                        if (popped === edge.id) break;
                    }
                    components.push(component);
                }
            } else if (discovery.get(edge.to)! < discovery.get(vertex)!) {
                edgeStack.push(edge.id);
                low.set(vertex, Math.min(low.get(vertex)!, discovery.get(edge.to)!));
            }
        }
    };

    for (const node of nodes) {
        if (!discovery.has(node.id)) walk(node.id, null);
    }
    for (const component of components) {
        const count = component.filter((id) => label.get(id)).length;
        if (count > 1) return false;
    }
    return true;
}

const NODES: NetworkNode[] = [
    { id: "A", parent: null },
    { id: "B", parent: "A" },
    { id: "C", parent: "A" },
    { id: "D", parent: "B" },
    { id: "E", parent: "B" },
    { id: "F", parent: "C" },
    { id: "G", parent: "C" },
    { id: "H", parent: "G" },
    { id: "I", parent: "G" },
];

describe("GalledTreeRecognition", () => {
    it("matches the biconnected-component oracle on a galled network", () => {
        const reticulations: Reticulation[] = [
            { from: "D", to: "F" },
            { from: "H", to: "I" },
        ];
        expect(oracle(NODES, reticulations)).toBe(true);
        const frames = collect({ nodes: NODES, reticulations });
        expect(frames.at(-1)?.meta["galled"]).toBe(true);
    });

    it("matches the oracle on a non-galled network and on a pure tree", () => {
        const overlapping: Reticulation[] = [
            { from: "D", to: "F" },
            { from: "E", to: "G" },
        ];
        expect(oracle(NODES, overlapping)).toBe(false);
        expect(collect({ nodes: NODES, reticulations: overlapping }).at(-1)?.meta["galled"]).toBe(false);

        expect(oracle(NODES, [])).toBe(true);
        expect(collect({ nodes: NODES, reticulations: [] }).at(-1)?.meta["galled"]).toBe(true);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            referenced.add(frame.codeLineNumber as number);
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
