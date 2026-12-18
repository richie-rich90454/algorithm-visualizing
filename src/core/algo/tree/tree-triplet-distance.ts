/**
 * tree-triplet-distance.ts – Triplet Distance Between Two Rooted Trees
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A triplet is a set of three leaves. In a rooted tree its shape is decided by
 * the deepest of the three pairwise lowest common ancestors (LCAs): the pair
 * under that LCA forms a cherry, and the third leaf is the outgroup. If all
 * three LCAs coincide, the triplet is unresolved (a star).
 *
 * The triplet distance counts how many triplets get different shapes in two
 * rooted trees on the same leaf set. It is a finer-grained relative of the
 * Robinson-Foulds distance and a rooted cousin of quartet distance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L^3 · n) – every triplet, with naive O(n) LCA per pair
 *   Space: O(n) – parent, depth, and per-frame state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The three leaves of the current triplet are YELLOW (comparing).
 *   - LCAs in tree A are PURPLE (highlight); LCAs in tree B are ORANGE (pivot).
 *   - Agreeing triplets turn GREEN (sorted); disagreeing ones turn RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The distance is symmetric and zero exactly when the rooted topologies
 *     induce the same triplet shapes.
 *   - Each triplet is handled independently, so the count is a plain sum.
 *   - Unresolved triplets (stars) agree only with other stars.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Parents = Record<string, string | null>;

interface TreeInput {
    parentMap?: Parents;
    ids?: string[];
}

const DEFAULT_IDS = ["R", "X", "Y", "Z", "L1", "L2", "L3", "L4", "L5"];

const DEFAULT_A: Parents = {
    R: null,
    X: "R",
    Z: "R",
    L1: "X",
    Y: "X",
    L2: "Y",
    L3: "Y",
    L4: "Z",
    L5: "Z",
};

const DEFAULT_B: Parents = {
    R: null,
    X: "R",
    Y: "R",
    L1: "X",
    L4: "X",
    L2: "Y",
    Z: "Y",
    L3: "Z",
    L5: "Z",
};

interface TreeInfo {
    children: Map<string, string[]>;
    parent: Map<string, string | null>;
    depth: Map<string, number>;
}

function analyze(parentMap: Map<string, string | null>, ids: string[]): TreeInfo {
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    const parent = new Map<string, string | null>();
    for (const id of ids) {
        const p = parentMap.get(id) ?? null;
        parent.set(id, p);
        if (p !== null && children.has(p)) {
            children.get(p)?.push(id);
        }
    }
    const depth = new Map<string, number>();
    const roots = ids.filter((id) => (parent.get(id) ?? null) === null);
    const queue: string[] = [...roots];
    for (const root of roots) {
        depth.set(root, 0);
    }
    const reached = new Set<string>(roots);
    for (let i = 0; i < queue.length; i += 1) {
        const current = queue[i] as string;
        for (const kid of children.get(current) ?? []) {
            if (reached.has(kid)) {
                continue;
            }
            reached.add(kid);
            depth.set(kid, (depth.get(current) ?? 0) + 1);
            queue.push(kid);
        }
    }
    return { children, parent, depth };
}

function lca(info: TreeInfo, u: string, v: string): string {
    const seen = new Set<string>();
    let cursor: string | null = u;
    while (cursor && !seen.has(cursor)) {
        seen.add(cursor);
        cursor = info.parent.get(cursor) ?? null;
    }
    const seenV = new Set<string>();
    cursor = v;
    while (cursor && !seen.has(cursor) && !seenV.has(cursor)) {
        seenV.add(cursor);
        cursor = info.parent.get(cursor) ?? null;
    }
    return cursor ?? u;
}

function tripletTopology(
    info: TreeInfo,
    triplet: [string, string, string],
): { text: string; pair: [string, string] | null } {
    const [a, b, c] = triplet;
    const pairs: Array<[string, string]> = [
        [a, b],
        [a, c],
        [b, c],
    ];
    const depths = pairs.map(([u, v]) => info.depth.get(lca(info, u, v)) ?? 0);
    const deepest = Math.max(...depths);
    const winners = pairs.filter((_, index) => depths[index] === deepest);
    if (winners.length !== 1) {
        return { text: "star", pair: null };
    }
    const pair = winners[0] as [string, string];
    const other = [a, b, c].find((leaf) => leaf !== pair[0] && leaf !== pair[1]) as string;
    return { text: `${pair[0]},${pair[1]}|${other}`, pair };
}

function combinations<T>(items: T[], size: number): T[][] {
    const result: T[][] = [];
    const build = (start: number, picked: T[]): void => {
        if (picked.length === size) {
            result.push([...picked]);
            return;
        }
        for (let index = start; index < items.length; index += 1) {
            picked.push(items[index] as T);
            build(index + 1, picked);
            picked.pop();
        }
    };
    build(0, []);
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { treeA?: TreeInput; treeB?: TreeInput; leaves?: string[] } | null) ?? {};
    const treeA = task.treeA ?? { parentMap: DEFAULT_A, ids: DEFAULT_IDS };
    const treeB = task.treeB ?? { parentMap: DEFAULT_B, ids: DEFAULT_IDS };

    const idsA = treeA.ids ?? DEFAULT_IDS;
    const idsB = treeB.ids ?? DEFAULT_IDS;
    const parentA = new Map<string, string | null>(Object.entries(treeA.parentMap ?? DEFAULT_A));
    const parentB = new Map<string, string | null>(Object.entries(treeB.parentMap ?? DEFAULT_B));

    const infoA = analyze(parentA, idsA);
    const infoB = analyze(parentB, idsB);

    const sharedIds = idsA.filter((id) => idsB.includes(id));
    const leaves =
        task.leaves ?? sharedIds.filter((id) => (infoA.children.get(id) ?? []).length === 0);

    const prefixA = "a:";
    const prefixB = "b:";
    const eid = (prefix: string, id: string): string => `node-${prefix}${id}`;

    const buildEntities = (
        prefix: string,
        parentMap: Map<string, string | null>,
        ids: string[],
    ): { nodes: ReturnType<typeof makeTreeNodes>; edges: ReturnType<typeof makeTreeEdges> } => {
        const prefixed = new Map<string, string | null>();
        for (const id of ids) {
            const p = parentMap.get(id) ?? null;
            prefixed.set(`${prefix}${id}`, p === null ? null : `${prefix}${p}`);
        }
        const prefixedIds = ids.map((id) => `${prefix}${id}`);
        const nodes = makeTreeNodes(prefixed, prefixedIds).map((node, index) => ({
            ...node,
            label: ids[index] as string,
        }));
        const edges = makeTreeEdges(prefixed, prefixedIds);
        return { nodes, edges };
    };

    const builtA = buildEntities(prefixA, parentA, idsA);
    const builtB = buildEntities(prefixB, parentB, idsB);
    const allNodes = [...builtA.nodes, ...builtB.nodes];
    const allEdges = [...builtA.edges, ...builtB.edges];

    let step = 0;
    let states = new Map<string, EntityState>();
    const reset = (): void => {
        states = new Map();
    };
    const mark = (id: string, state: EntityState): void => {
        states.set(id, state);
    };
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: allNodes.map((node) => ({ ...node, state: states.get(node.id) ?? "unvisited" })),
        edges: allEdges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    reset();
    yield snap("Collect the shared leaf set and prepare every triplet.", 0, {
        leaves: leaves.length,
        triplets: (leaves.length * (leaves.length - 1) * (leaves.length - 2)) / 6,
    });

    if (leaves.length < 3) {
        yield snap("Fewer than three leaves – the triplet distance is 0.", 5, { distance: 0 });
        return;
    }

    let distance = 0;
    let shared = 0;
    const triplets = combinations(leaves, 3);

    for (let index = 0; index < triplets.length; index += 1) {
        const triplet = triplets[index] as [string, string, string];

        reset();
        for (const leaf of triplet) {
            mark(eid(prefixA, leaf), "comparing");
            mark(eid(prefixB, leaf), "comparing");
        }
        yield snap(`Triplet ${index + 1}/${triplets.length}: (${triplet.join(", ")}).`, 1, {
            triplet: triplet.join(","),
            index,
        });

        const lcasA = [
            lca(infoA, triplet[0], triplet[1]),
            lca(infoA, triplet[0], triplet[2]),
            lca(infoA, triplet[1], triplet[2]),
        ];
        const lcasB = [
            lca(infoB, triplet[0], triplet[1]),
            lca(infoB, triplet[0], triplet[2]),
            lca(infoB, triplet[1], triplet[2]),
        ];
        reset();
        for (const leaf of triplet) {
            mark(eid(prefixA, leaf), "comparing");
            mark(eid(prefixB, leaf), "comparing");
        }
        for (const node of lcasA) {
            mark(eid(prefixA, node), "highlight");
        }
        for (const node of lcasB) {
            mark(eid(prefixB, node), "pivot");
        }
        yield snap(`Pairwise LCAs in A: ${lcasA.join(", ")}; in B: ${lcasB.join(", ")}.`, 2, {
            triplet: triplet.join(","),
        });

        const topoA = tripletTopology(infoA, triplet);
        const topoB = tripletTopology(infoB, triplet);
        reset();
        for (const leaf of triplet) {
            mark(eid(prefixA, leaf), "comparing");
            mark(eid(prefixB, leaf), "comparing");
        }
        for (const leaf of topoA.pair ?? []) {
            mark(eid(prefixA, leaf), "sorted");
        }
        for (const leaf of topoB.pair ?? []) {
            mark(eid(prefixB, leaf), "sorted");
        }
        yield snap(`Tree A resolves ${topoA.text}; tree B resolves ${topoB.text}.`, 3, {
            triplet: triplet.join(","),
            topologyA: topoA.text,
            topologyB: topoB.text,
        });

        const agree = topoA.text === topoB.text;
        if (agree) {
            shared += 1;
        } else {
            distance += 1;
        }
        reset();
        for (const leaf of triplet) {
            mark(eid(prefixA, leaf), agree ? "sorted" : "error");
            mark(eid(prefixB, leaf), agree ? "sorted" : "error");
        }
        yield snap(
            agree
                ? `Topologies agree – shared ${shared}, distance ${distance}.`
                : `Topologies differ – shared ${shared}, distance ${distance}.`,
            4,
            { agree, shared, distance },
        );
    }

    for (const node of allNodes) {
        mark(node.id, "sorted");
    }
    yield snap(
        `Done – ${distance} of ${triplets.length} triplets disagree (${shared} shared).`,
        5,
        { distance, shared, triplets: triplets.length },
    );
}

const module: AlgorithmModule = {
    id: "tree-triplet-distance",
    name: "Triplet Distance",
    category: "tree",
    complexity: { time: "O(L^3 · n)", space: "O(n)" },
    defaultInput: {
        treeA: { parentMap: DEFAULT_A, ids: DEFAULT_IDS },
        treeB: { parentMap: DEFAULT_B, ids: DEFAULT_IDS },
    },
    visualType: "tree",
    run,
    pseudocode: [
        "collect the shared leaf set from both trees",
        "for each unordered triplet of leaves",
        "compute the three pairwise LCAs in each tree",
        "the pair with the deepest LCA is the triplet topology",
        "if the two topologies differ, increase the distance",
        "done: return the triplet distance",
    ],
    education: {
        intuition:
            "Three leaves can only be arranged two ways in a rooted tree: either one pair is a cherry with the third as outgroup, or all three spring from one node. Looking at which pairwise LCA sits deepest reveals that shape. Comparing the shapes triplet by triplet gives a fine-grained measure of how differently two rooted trees group the same leaves.",
        invariants: [
            "Every triplet is classified independently of the others.",
            "For three leaves, the maximum LCA depth is attained by a unique pair or by all three pairs.",
            "The running distance equals the number of triplets whose topology strings differ so far.",
        ],
        correctness:
            "In a rooted tree the LCA of any pair of leaves lies on the path from that pair to the root. For three leaves the deepest pairwise LCA contains exactly the two leaves of its pair, so it uniquely identifies the resolved triplet shape; when all three LCAs coincide the triplet is a star. The algorithm computes exactly this classification for both trees and counts the mismatches, which is the definition of triplet distance.",
        complexityRationale:
            "There are O(L^3) triplets. Each one performs six naive LCA queries, and an LCA query walks at most O(n) ancestors, giving O(L^3 · n) time. The parent, depth, and state maps hold O(n) entries, so space is linear.",
        uses: [
            "Comparing rooted phylogenetic trees more sensitively than Robinson-Foulds",
            "Evaluating hierarchical clustering outputs on the same items",
            "Ranking syntax or dependency trees in natural language processing",
            "Testing whether two taxonomies group their leaves consistently",
        ],
        references: [
            "D. E. Critchlow, D. K. Pearl, and C. Qian, The triples distance for rooted phylogenetic trees, Systematic Biology 45 (1996)",
            "M. Dourado, R. A. do Nascimento, and M. S. P. de Souza, Triplet distance between rooted trees, Information Processing Letters (2013)",
            "C. Semple and M. Steel, Phylogenetics, Oxford University Press (2003)",
        ],
        workedExample:
            "For leaves {L1, L2, L3}, suppose tree A has L2 and L3 as a cherry (L2,L3|L1) while tree B puts L1 and L2 together (L1,L2|L3). The two topology strings differ, so this triplet adds 1 to the distance. A triplet that is a star in both trees adds 0.",
    },
};

export default module;
