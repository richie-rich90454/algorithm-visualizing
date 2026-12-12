/**
 * vertical-order-traversal.test.ts - Independent column/level oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./vertical-order-traversal";

interface Spec {
    id: string;
    left: string | null;
    right: string | null;
}

interface OracleInput {
    root: string;
    nodes: Spec[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/**
 * Independent oracle: assign horizontal distance and level recursively, then
 * break ties by breadth-first discovery order, which is the definition of
 * "top to bottom, left to right" for one column.
 */
function oracle({ root, nodes }: OracleInput): string[] {
    const left = new Map<string, string | null>();
    const right = new Map<string, string | null>();
    for (const node of nodes) {
        left.set(node.id, node.left);
        right.set(node.id, node.right);
    }
    const hd = new Map<string, number>([[root, 0]]);
    const level = new Map<string, number>([[root, 0]]);
    const seq = new Map<string, number>();
    const queue: string[] = [root];
    let tick = 0;
    while (queue.length > 0) {
        const id = queue.shift() as string;
        seq.set(id, tick);
        tick += 1;
        const l = left.get(id) ?? null;
        const r = right.get(id) ?? null;
        if (l !== null) {
            hd.set(l, (hd.get(id) ?? 0) - 1);
            level.set(l, (level.get(id) ?? 0) + 1);
            queue.push(l);
        }
        if (r !== null) {
            hd.set(r, (hd.get(id) ?? 0) + 1);
            level.set(r, (level.get(id) ?? 0) + 1);
            queue.push(r);
        }
    }
    return [...hd.keys()].sort((a, b) => {
        const byColumn = (hd.get(a) ?? 0) - (hd.get(b) ?? 0);
        if (byColumn !== 0) return byColumn;
        const byLevel = (level.get(a) ?? 0) - (level.get(b) ?? 0);
        if (byLevel !== 0) return byLevel;
        return (seq.get(a) ?? 0) - (seq.get(b) ?? 0);
    });
}

const DEFAULT: OracleInput = {
    root: "A",
    nodes: [
        { id: "A", left: "B", right: "C" },
        { id: "B", left: "D", right: "E" },
        { id: "C", left: "F", right: "G" },
        { id: "D", left: null, right: null },
        { id: "E", left: null, right: null },
        { id: "F", left: null, right: null },
        { id: "G", left: null, right: null },
    ],
};

describe("VerticalOrderTraversal", () => {
    it("matches the independent column oracle", () => {
        const frames = collect({ root: DEFAULT.root, nodes: DEFAULT.nodes });
        const last = frames[frames.length - 1];
        expect(last?.meta["order"]).toEqual(oracle(DEFAULT));
        expect(oracle(DEFAULT)).toEqual(["D", "B", "A", "E", "F", "C", "G"]);
    });

    it("agrees with the oracle on a skewed tree", () => {
        const input: OracleInput = {
            root: "R",
            nodes: [
                { id: "R", left: "S", right: null },
                { id: "S", left: "T", right: "U" },
                { id: "T", left: null, right: "V" },
                { id: "U", left: null, right: null },
                { id: "V", left: null, right: null },
            ],
        };
        const frames = collect(input);
        expect(frames[frames.length - 1]?.meta["order"]).toEqual(oracle(input));
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(100);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
