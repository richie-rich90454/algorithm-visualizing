/**
 * schieber-vishkin-lca.ts - Schieber-Vishkin O(1) Lowest Common Ancestor
 *
 * The Schieber-Vishkin algorithm labels every node with an integer whose
 * trailing zeros name a vertical path. Each node also stores a bit mask of the
 * paths on its route to the root, so a query becomes a handful of bitwise
 * operations. Preprocessing is linear and each query is constant time.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface LcaInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    queries?: Array<[string, string]>;
}

interface QueryResult {
    u: string;
    v: string;
    lca: string;
    jMask: number;
    climbU: string;
    climbV: string;
}

/** Least significant set bit. */
function lsb(value: number): number {
    return value & -value;
}

/** Highest set bit as a power of two. */
function highBit(value: number): number {
    return value <= 0 ? 0 : 1 << (31 - Math.clz32(value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LcaInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "E",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];
    const queries = task.queries ?? [
        ["D", "H"],
        ["F", "G"],
        ["C", "B"],
    ];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const children = new Map<string, string[]>();
    for (const id of ids) {
        children.set(id, []);
    }
    for (const [child, parent] of parentMap) {
        if (parent && children.has(parent)) {
            children.get(parent)?.push(child);
        }
    }
    const roots = ids.filter((id) => !parentMap.get(id));
    const root = roots[0] ?? ids[0] ?? "";

    const order: string[] = [];
    const depth = new Map<string, number>();
    const walk = (id: string, d: number): void => {
        if (depth.has(id)) return;
        order.push(id);
        depth.set(id, d);
        for (const child of children.get(id) ?? []) {
            walk(child, d + 1);
        }
    };
    if (root !== "") {
        walk(root, 0);
    }
    for (const id of ids) {
        if (!order.includes(id)) {
            walk(id, 0);
        }
    }

    const preIndex = new Map<string, number>();
    order.forEach((id, index) => preIndex.set(id, index + 1));

    const inlabel = new Map<string, number>();
    for (const id of ids) {
        inlabel.set(id, preIndex.get(id) ?? 1);
    }
    for (let i = order.length - 1; i > 0; i -= 1) {
        const id = order[i] as string;
        const parent = parentMap.get(id);
        if (!parent) {
            continue;
        }
        if (lsb(inlabel.get(parent) ?? 1) < lsb(inlabel.get(id) ?? 1)) {
            inlabel.set(parent, inlabel.get(id) ?? 1);
        }
    }

    const ascendant = new Map<string, number>();
    if (root !== "") {
        ascendant.set(root, lsb(inlabel.get(root) ?? 1));
    }
    for (let i = 1; i < order.length; i += 1) {
        const id = order[i] as string;
        const parent = parentMap.get(id);
        if (!parent) {
            ascendant.set(id, lsb(inlabel.get(id) ?? 1));
            continue;
        }
        ascendant.set(id, (ascendant.get(parent) ?? 0) | lsb(inlabel.get(id) ?? 1));
    }

    const link = new Map<number, string>();
    if (root !== "") {
        link.set(inlabel.get(root) ?? 1, root);
    }
    for (let i = 1; i < order.length; i += 1) {
        const id = order[i] as string;
        const parent = parentMap.get(id);
        if (!parent) {
            continue;
        }
        if (inlabel.get(id) !== inlabel.get(parent)) {
            link.set(inlabel.get(id) ?? 1, parent);
        }
    }

    const solve = (u: string, v: string): QueryResult => {
        const iu = inlabel.get(u) ?? 1;
        const iv = inlabel.get(v) ?? 1;
        if (iu === iv) {
            const answer = (depth.get(u) ?? 0) <= (depth.get(v) ?? 0) ? u : v;
            return { u, v, lca: answer, jMask: lsb(iu), climbU: u, climbV: v };
        }
        const iMask = highBit(iu ^ iv);
        const shared = (ascendant.get(u) ?? 0) & (ascendant.get(v) ?? 0);
        const jMask = lsb(shared & ~(iMask - 1));
        let climbU = u;
        if (jMask !== lsb(iu)) {
            const k = highBit((ascendant.get(u) ?? 0) & (jMask - 1));
            const target = (iu & ~(k - 1)) | k;
            climbU = link.get(target) ?? u;
        }
        let climbV = v;
        if (jMask !== lsb(iv)) {
            const k = highBit((ascendant.get(v) ?? 0) & (jMask - 1));
            const target = (iv & ~(k - 1)) | k;
            climbV = link.get(target) ?? v;
        }
        const answer = (depth.get(climbU) ?? 0) <= (depth.get(climbV) ?? 0) ? climbU : climbV;
        return { u, v, lca: answer, jMask, climbU, climbV };
    };

    let step = 0;
    const emit = (
        states: Record<string, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
        labels?: Map<string, string>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({
                ...node,
                label: labels?.get(node.id.replace("node-", "")) ?? node.label,
                state: states[node.id.replace("node-", "")] ?? "idle",
            })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    const allStates = (state: EntityState): Record<string, EntityState> => {
        const result: Record<string, EntityState> = {};
        for (const id of ids) {
            result[id] = state;
        }
        return result;
    };

    if (ids.length === 0) {
        yield emit({}, "Empty tree - there is no ancestor to report.", 0, { answers: [] });
        return;
    }

    yield emit(
        {},
        `Root the tree at ${root} and number nodes in preorder ${order.join(", ")}.`,
        0,
        {
            root,
            preorder: order,
        },
    );

    const labelMap = new Map<string, string>();
    for (const id of ids) {
        labelMap.set(id, `${id}:${inlabel.get(id)}`);
    }
    yield emit(
        {},
        `Give every node its own vertical-path label ${ids.map((id) => `${id}=${inlabel.get(id)}`).join(", ")}.`,
        1,
        {
            inlabels: Object.fromEntries(inlabel),
        },
        labelMap,
    );

    const pathStates: Record<string, EntityState> = {};
    for (const id of ids) {
        pathStates[id] = "visited";
    }
    yield emit(
        pathStates,
        "Lift the largest low bit label into every parent so each vertical path shares one label.",
        2,
        {
            inlabels: Object.fromEntries(inlabel),
        },
        labelMap,
    );

    const ascMap = new Map<string, string>();
    for (const id of ids) {
        ascMap.set(id, `${id}:${(ascendant.get(id) ?? 0).toString(2)}`);
    }
    yield emit(
        {},
        "Store the ascendant mask: the set of path bits on the way to the root.",
        3,
        {
            ascendants: Object.fromEntries(ascendant),
        },
        ascMap,
    );

    yield emit(
        {},
        "Link every vertical-path head to its parent so a path bit can be climbed.",
        4,
        {
            links: [...link.entries()].map(([label, id]) => `${label}->${id}`),
        },
        ascMap,
    );

    const results: QueryResult[] = [];
    for (const [u, v] of queries) {
        const result = solve(u, v);
        results.push(result);
        const pairStates: Record<string, EntityState> = {};
        for (const id of ids) {
            pairStates[id] = id === u || id === v ? "comparing" : "idle";
        }
        yield emit(
            pairStates,
            `Query LCA(${u}, ${v}): compare labels ${inlabel.get(u)} and ${inlabel.get(v)}.`,
            5,
            {
                u,
                v,
            },
        );
        yield emit(
            pairStates,
            `The highest differing label bit and the shared masks give j = ${result.jMask}.`,
            6,
            {
                u,
                v,
                j: result.jMask,
            },
        );
        const climbStates: Record<string, EntityState> = {};
        for (const id of ids) {
            climbStates[id] = id === result.climbU || id === result.climbV ? "active" : "idle";
        }
        yield emit(
            climbStates,
            `Climb each side to the j path: ${result.climbU} and ${result.climbV}; the shallower is the answer.`,
            7,
            {
                u,
                v,
                climbU: result.climbU,
                climbV: result.climbV,
            },
        );
        const answerStates: Record<string, EntityState> = {};
        for (const id of ids) {
            answerStates[id] = id === result.lca ? "sorted" : "idle";
        }
        yield emit(answerStates, `LCA(${u}, ${v}) = ${result.lca}.`, 7, {
            u,
            v,
            lca: result.lca,
        });
    }

    yield emit(
        allStates("sorted"),
        `Answered ${results.length} queries in constant time each.`,
        7,
        {
            answers: results.map((result) => `${result.u},${result.v}=${result.lca}`),
        },
    );
}

const module: AlgorithmModule = {
    id: "schieber-vishkin-lca",
    name: "Schieber-Vishkin LCA",
    category: "tree",
    complexity: { time: "O(n) preprocessing, O(1) query", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "E" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
        queries: [
            ["D", "H"],
            ["F", "G"],
            ["C", "B"],
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and number nodes in preorder",
        "give every node its own vertical-path label",
        "lift the largest low bit label into every parent",
        "store each node's ascendant path mask",
        "link every path head to its parent",
        "for a query, find the highest differing label bit",
        "mask the shared ascendants to locate the answer path",
        "climb each side to that path and return the shallower node",
    ],
    education: {
        intuition:
            "Schieber-Vishkin turns the tree into overlapping vertical paths. Path labels are integers, and the lowest set bit of a label says how high its path sits. A query compares the two labels, finds the highest bit where they differ, then uses the stored ancestor masks to jump to the path that holds the answer. Everything is bitwise arithmetic, so a query takes constant time.",
        invariants: [
            "Nodes on one vertical path share the same inlabel.",
            "If a node is an ancestor of another, its inlabel is an ancestor label in the conceptual perfect binary tree and its lowest set bit is at least as large.",
            "The ascendant mask of a node contains exactly the path bits between that node and the root.",
        ],
        correctness:
            "The lowest set bit of inlabel(LCA(u, v)) is the lowest shared ascendant bit at or above the highest bit where inlabel(u) and inlabel(v) differ. Masking the shared ascendant masks with that bit isolates the answer path. For each side, the highest remaining path bit below the answer identifies the last path before the answer, and its stored link points to the parent of that path's head. Both resulting nodes lie on the answer path, so the shallower one is the lowest common ancestor.",
        complexityRationale:
            "A preorder walk, one reverse pass to propagate labels, one forward pass for masks and links, all touch each node once, so preprocessing is O(n) time and space. A query performs a constant number of bitwise operations and map lookups, so it is O(1).",
        uses: [
            "Constant-time ancestor queries in static trees",
            "Fast LCA primitives inside tree path and subtree algorithms",
            "Parallel and external-memory tree processing where bit tricks beat pointers",
        ],
        references: [
            "Schieber and Vishkin, On Finding Lowest Common Ancestors: Simplification and Parallelization, SIAM Journal on Computing, 1988",
            "Bender and Farach-Colton, The LCA Problem Revisited, LATIN 2000",
        ],
        workedExample:
            "In a tree where D and H are leaves under B and E, the labels of D and H differ first at a high bit. The shared ascendant mask keeps the path bit of their common ancestor B, so both climbs land on B and B is returned as LCA(D, H).",
    },
};

export default module;
