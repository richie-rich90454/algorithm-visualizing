/**
 * mo-on-tree.test.ts – Checks for the tree Mo window.
 */

import { describe, expect, it } from "vitest";
import module from "./mo-on-tree";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; label: string; state: string }>;
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

type Pair = [string, string];

const EDGES: Pair[] = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["B", "E"],
    ["C", "F"],
    ["C", "G"],
];
const VALUES: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7 };
const QUERIES: Pair[] = [
    ["D", "E"],
    ["D", "G"],
    ["A", "F"],
    ["E", "E"],
    ["B", "C"],
];

function frames(input: unknown = module.defaultInput): Frame[] {
    return [...module.run(input)] as unknown as Frame[];
}

/** Independent oracle: walk each path through parent pointers and sum its values. */
function pathSums(): number[] {
    const parent = new Map<string, string | null>();
    const adjacency = new Map<string, string[]>();
    for (const [a, b] of EDGES) {
        adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
        adjacency.set(b, [...(adjacency.get(b) ?? []), a]);
    }
    const queue = ["A"];
    parent.set("A", null);
    while (queue.length > 0) {
        const v = queue.shift() as string;
        for (const w of adjacency.get(v) ?? []) {
            if (!parent.has(w)) {
                parent.set(w, v);
                queue.push(w);
            }
        }
    }
    const ancestors = (v: string): string[] => {
        const list: string[] = [];
        let current: string | null = v;
        while (current !== null) {
            list.push(current);
            current = parent.get(current) ?? null;
        }
        return list;
    };
    return QUERIES.map(([u, v]) => {
        const up = ancestors(u);
        const down = ancestors(v);
        const common = new Set(down);
        const meet = up.find((node) => common.has(node)) as string;
        const path: string[] = [];
        let current = u;
        while (current !== meet) {
            path.push(current);
            current = parent.get(current) as string;
        }
        path.push(meet);
        const tail: string[] = [];
        current = v;
        while (current !== meet) {
            tail.push(current);
            current = parent.get(current) as string;
        }
        path.push(...tail.reverse());
        return path.reduce((sum, node) => sum + (VALUES[node] ?? 0), 0);
    });
}

describe("Mo's Algorithm on Trees", () => {
    it("answers every path query like the brute-force walk", () => {
        const last = frames().at(-1) as Frame;
        expect(last.meta.answers).toEqual(pathSums());
        expect(last.meta.answers).toEqual([11, 17, 10, 5, 6]);
    });

    it("works on a deeper tree", () => {
        const edges: Pair[] = [
            ["A", "B"],
            ["B", "C"],
            ["C", "D"],
            ["D", "E"],
        ];
        const values = { A: 1, B: 2, C: 3, D: 4, E: 5 };
        const queries: Pair[] = [
            ["E", "A"],
            ["B", "D"],
            ["C", "C"],
        ];
        const last = frames({ edges, root: "A", values, queries }).at(-1) as Frame;
        expect(last.meta.answers).toEqual([15, 9, 3]);
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (module.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates on a cyclic edge list", () => {
        const all = frames({
            edges: [
                ["A", "B"],
                ["B", "C"],
                ["C", "A"],
            ],
            root: "A",
            values: { A: 1, B: 2, C: 3 },
            queries: [
                ["A", "C"],
                ["B", "B"],
            ],
        });
        const last = all[all.length - 1] as Frame;
        expect(last.meta.answers).toEqual([6, 2]);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
