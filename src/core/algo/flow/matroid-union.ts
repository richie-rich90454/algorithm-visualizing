/**
 * matroid-union.ts - Matroid Union (Two Graphic Matroids)
 *
 * The union M1 ∨ M2 contains every set that can be split into an independent
 * set of M1 and an independent set of M2. It is computed by the standard
 * reduction: double every element, let the first matroid be the direct sum of
 * M1 on the first copies and M2 on the second copies, and let the second
 * matroid allow at most one copy of each element. Matroid intersection on this
 * doubled ground set yields a maximum union set. Here both matroids are
 * graphic, so the result is a maximum set of edges that splits into two
 * edge-disjoint forests (two spanning trees when the graph allows).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vertices?: string[]; edges?: Array<[string, string]> } | null) ?? {};
    const edges: Array<[string, string]> = Array.isArray(task.edges)
        ? task.edges.map((e) => [String(e[0]), String(e[1])] as [string, string])
        : [
              ["0", "1"],
              ["1", "2"],
              ["2", "3"],
              ["3", "4"],
              ["0", "2"],
              ["2", "4"],
              ["4", "1"],
              ["1", "3"],
              ["0", "4"],
          ];
    const vertexSet = new Set<string>(task.vertices ?? []);
    for (const [u, v] of edges) {
        vertexSet.add(u);
        vertexSet.add(v);
    }
    const vertices = [...vertexSet];
    const m = edges.length;
    const copies = 2 * m;
    const SRC = copies;
    const SNK = copies + 1;
    const first = (e: number): boolean => e < m;
    const original = (e: number): number => (e < m ? e : e - m);
    let step = 0;

    const isForest = (edgeIds: number[]): boolean => {
        const parent = new Map<string, string>(vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let root = x;
            while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
            while ((parent.get(x) ?? x) !== root) {
                const next = parent.get(x) ?? root;
                parent.set(x, root);
                x = next;
            }
            return root;
        };
        for (const index of edgeIds) {
            const [u, v] = edges[index] as [string, string];
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) return false;
            parent.set(ru, rv);
        }
        return true;
    };

    // M1': direct sum of the two graphic matroids on the two copies.
    const ind1 = (set: Set<number>): boolean => {
        const copy0 = [...set].filter((e) => first(e)).map(original);
        const copy1 = [...set].filter((e) => !first(e)).map(original);
        return isForest(copy0) && isForest(copy1);
    };
    // M2': at most one copy of each original element.
    const ind2 = (set: Set<number>): boolean => {
        const seen = new Set<number>();
        for (const e of set) {
            const index = original(e);
            if (seen.has(index)) return false;
            seen.add(index);
        }
        return true;
    };

    const selected = new Set<number>();

    const cells = (hot: Map<number, EntityState> = new Map()): VisualEntity[] => {
        const list: VisualEntity[] = [];
        for (let copy = 0; copy < 2; copy += 1) {
            for (let e = 0; e < m; e += 1) {
                const element = copy * m + e;
                const [u, v] = edges[e] as [string, string];
                list.push({
                    id: `cell-${copy}-${e}`,
                    type: "cell" as const,
                    label: `${u}-${v}`,
                    value: element,
                    state: hot.get(element) ?? (selected.has(element) ? "sorted" : "unvisited"),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: copy, col: e, element },
                });
            }
        }
        return list;
    };

    const frame = (
        line: number,
        description: string,
        hot: Map<number, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(hot),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(0, `Double ${m} elements into ${copies} copies: first row for M1, second row for M2.`, new Map(), {
        elements: m,
        copies,
    });
    yield frame(1, "Common independent set starts empty.", new Map(), {
        size: 0,
    });

    for (let round = 0; round < 64; round += 1) {
        const adj: number[][] = Array.from({ length: copies + 2 }, () => []);
        let arcs1 = 0;
        let arcs2 = 0;
        for (let f = 0; f < copies; f += 1) {
            if (selected.has(f)) continue;
            const test = new Set(selected);
            test.add(f);
            if (ind1(test)) {
                adj[SRC]?.push(f);
                arcs1 += 1;
            }
            if (ind2(test)) {
                adj[f]?.push(SNK);
                arcs2 += 1;
            }
        }
        for (const x of selected) {
            for (let y = 0; y < copies; y += 1) {
                if (selected.has(y)) continue;
                const test = new Set(selected);
                test.delete(x);
                test.add(y);
                if (ind1(test)) {
                    adj[x]?.push(y);
                    arcs1 += 1;
                }
                if (ind2(test)) {
                    adj[y]?.push(x);
                    arcs2 += 1;
                }
            }
        }

        const inSet = new Map<number, EntityState>([...selected].map((e) => [e, "sorted"]));
        yield frame(2, `First matroid exchange arcs: ${arcs1} (addable copies and copy exchanges).`, inSet, {
            arcs: arcs1,
        });
        yield frame(3, `Second matroid exchange arcs: ${arcs2} (one copy per original element).`, inSet, {
            arcs: arcs2,
        });

        const previous = new Map<number, number>();
        const queue = [SRC];
        previous.set(SRC, -1);
        while (queue.length > 0 && !previous.has(SNK)) {
            const u = queue.shift() as number;
            for (const v of adj[u] ?? []) {
                if (!previous.has(v)) {
                    previous.set(v, u);
                    queue.push(v);
                }
            }
        }
        if (!previous.has(SNK)) {
            yield frame(4, "No augmenting path remains; the common independent set is maximum.", inSet, {
                size: selected.size,
            });
            break;
        }
        const path: number[] = [];
        let cursor = SNK;
        while (cursor !== SRC) {
            cursor = previous.get(cursor) as number;
            if (cursor !== SRC) path.push(cursor);
        }
        const pathHot = new Map<number, EntityState>();
        for (const e of path) pathHot.set(e, selected.has(e) ? "swapped" : "path");
        yield frame(4, `Shortest augmenting path visits ${path.length} copies; toggle it to grow the set.`, pathHot, {
            path: path.join(","),
        });

        for (const e of path) {
            if (selected.has(e)) selected.delete(e);
            else selected.add(e);
        }
        const afterHot = new Map<number, EntityState>([...selected].map((e) => [e, "sorted"]));
        for (const e of path) afterHot.set(e, "highlight");
        yield frame(5, `Toggled the path; common independent set now has ${selected.size} copies.`, afterHot, {
            size: selected.size,
        });
    }

    const firstCopy = [...selected].filter(first).map(original).sort((a, b) => a - b);
    const secondCopy = [...selected].filter((e) => !first(e)).map(original).sort((a, b) => a - b);
    yield frame(6, `Project copies back: forest 1 uses [${firstCopy.join(", ")}], forest 2 uses [${secondCopy.join(", ")}].`, new Map(), {
        forest1: firstCopy.join(","),
        forest2: secondCopy.join(","),
    });
    yield frame(7, `Done: maximum union size is ${selected.size} edges (two edge-disjoint forests).`, new Map(), {
        unionSize: selected.size,
    });
}

const module: AlgorithmModule = {
    id: "matroid-union",
    name: "Matroid Union",
    category: "flow",
    complexity: { time: "O(r * E^2) independence checks", space: "O(V + E)" },
    defaultInput: {
        vertices: ["0", "1", "2", "3", "4"],
        edges: [
            ["0", "1"],
            ["1", "2"],
            ["2", "3"],
            ["3", "4"],
            ["0", "2"],
            ["2", "4"],
            ["4", "1"],
            ["1", "3"],
            ["0", "4"],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "double each element into a first and second copy",
        "start with an empty common independent set",
        "add exchange arcs valid in the first matroid",
        "add exchange arcs valid in the second matroid",
        "find a shortest augmenting path from a source to a sink",
        "toggle the path elements into the common set",
        "project each chosen copy back to its original element",
        "done: report the maximum union size",
    ],
    education: {
        intuition:
            "The union of two matroids contains everything that splits into an independent set of each. Doubling the elements turns this into an intersection: one matroid lives on the first copies, the other on the second copies, and a partition matroid forbids using both copies of the same element. An augmenting path in the exchange graph then grows the common set exactly as in matroid intersection.",
        invariants: [
            "The common set is independent in the direct-sum matroid and in the partition matroid.",
            "Each original element appears at most once across the two copies.",
            "Projecting the two copies gives two disjoint independent sets.",
        ],
        correctness:
            "Every union-independent set I = I1 ∪ I2 lifts to a common independent set by putting I1 in copy one and I2 in copy two, with duplicates removed. Conversely every common independent set projects to a union-independent set of the same size once duplicate copies are dropped. The matroid intersection augmenting-path theorem therefore gives a maximum common set, and its projection is a maximum union set. For two graphic matroids this is precisely a maximum set of edges that splits into two forests.",
        complexityRationale:
            "Each augmentation builds an exchange graph with O(E) vertices and O(E^2) arc tests, each test running a union-find independence check, and there are O(r) augmentations for rank r. Space holds the two copies and the exchange graph, O(V + E).",
        uses: [
            "Packing spanning trees and computing arboricity",
            "Covering a graph by forests or by matchings",
            "Partitioning elements among several independent systems",
        ],
        references: [
            "J. Edmonds, \"Matroid Partition\", Mathematics of the Decision Sciences, 1968",
            "J. Edmonds, \"Submodular Functions, Matroids, and Certain Polyhedra\", Combinatorial Structures, 1970",
            "A. Schrijver, Combinatorial Optimization: Polyhedra and Efficiency, Part IV",
        ],
        workedExample:
            "On five vertices with the two spanning trees 0-1, 1-2, 2-3, 3-4 and 0-2, 2-4, 4-1, 1-3 plus the extra edge 0-4, the doubled set has 18 copies. Intersection selects 8 copies, four for each forest, so the union size is 8: two edge-disjoint spanning trees. The extra edge cannot be added because either it duplicates an element or it creates a cycle in one of the forests.",
    },
};

export default module;
