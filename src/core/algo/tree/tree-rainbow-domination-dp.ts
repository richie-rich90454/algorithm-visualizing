/**
 * tree-rainbow-domination-dp.ts - Rainbow Domination Number of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A rainbow dominating function assigns each vertex a subset of r colors.
 * A vertex is dominated for color c when c is in its own subset or in the
 * subset of a neighbor. The rainbow domination number is the minimum of the
 * total number of colors assigned over all valid functions.
 *
 * Rooting the tree makes the problem local. For a fixed subset S at vertex v,
 * the children are combined while tracking U, the union of their subsets. A
 * color missing from both S and U must come from v's parent, which gives the
 * need mask M = complement(S union U). A child may only request colors that v
 * actually offers, so its need mask must be a subset of S.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * 4^r * 2^r) - r colors, 2^r subsets, 2^r need masks
 *   Space: O(n * 2^r * 2^r) for the DP tables and traces
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being solved is YELLOW (comparing).
 *   - Solved vertices are BLUE (visited).
 *   - The final assignment marks every vertex GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface Task {
    edges?: Array<[string, string]>;
    root?: string;
    colors?: number;
}

const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["B", "E"],
    ["C", "F"],
];

function popcount(value: number): number {
    let count = 0;
    let x = value;
    while (x > 0) {
        count += x & 1;
        x >>>= 1;
    }
    return count;
}

function subsetName(subset: number, colors: number): string {
    const parts: string[] = [];
    for (let color = 0; color < colors; color += 1) {
        if ((subset & (1 << color)) !== 0) parts.push(String(color + 1));
    }
    return `{${parts.join(",")}}`;
}

interface Entry {
    cost: number;
    states: number[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : DEFAULT_EDGES;
    const edgesIn = rawEdges.filter(
        (pair) => Array.isArray(pair) && typeof pair[0] === "string" && typeof pair[1] === "string" && pair[0] !== pair[1],
    );
    const labels = [...new Set(edgesIn.flatMap(([a, b]) => [a, b]))].sort();
    const colors = Number.isInteger(task.colors) && (task.colors as number) >= 1 && (task.colors as number) <= 3
        ? (task.colors as number)
        : 2;
    const full = (1 << colors) - 1;

    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [];
    for (const [a, b] of edgesIn) {
        adjacency[a]?.push(b);
        adjacency[b]?.push(a);
    }
    for (const label of labels) adjacency[label] = [...new Set(adjacency[label] ?? [])].sort();

    const root = task.root && adjacency[task.root] ? task.root : (labels[0] ?? "A");
    const parent = new Map<string, string | null>();
    const children: Record<string, string[]> = {};
    const order: string[] = [];
    const queue = [root];
    parent.set(root, null);
    while (queue.length > 0) {
        const vertex = queue.shift() as string;
        order.push(vertex);
        children[vertex] = [];
        for (const neighbor of adjacency[vertex] ?? []) {
            if (parent.has(neighbor)) continue;
            parent.set(neighbor, vertex);
            children[vertex]?.push(neighbor);
            queue.push(neighbor);
        }
    }
    const ids = order.length > 0 ? order : ["A"];

    const nodes = makeTreeNodes(parent, ids);
    const edges = makeTreeEdges(parent, ids);
    const byId = new Map(nodes.map((node) => [node.id.slice("node-".length), node]));

    const dp: Record<string, number[][]> = {};
    const trace: Record<string, Array<Array<Entry | undefined>>> = {};
    const solved = new Set<string>();
    let active: string | null = null;
    let activeSubset = 0;
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: MetaValue = {},
        assignment: Record<string, number> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const subset = assignment[node.label];
            let state: EntityState = solved.has(node.label) ? "visited" : "unvisited";
            if (node.label === active) state = "comparing";
            if (subset !== undefined && !solved.has(node.label)) state = "highlight";
            return {
                ...node,
                label: subset === undefined ? node.label : `${node.label}:${subsetName(subset, colors)}`,
                state,
                metadata: { ...node.metadata, subset: subset ?? -1 },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                colors,
                activeSubset: active === null ? null : subsetName(activeSubset, colors),
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    yield snapshot(`Read the tree with ${ids.length} vertices and use r = ${colors} colors.`, 0, {
        root,
    });
    const postorder = [...order].reverse();
    yield snapshot(`Process vertices children-before-parents: ${postorder.join(", ")}.`, 1, {
        order: postorder,
    });

    for (const vertex of postorder) {
        active = vertex;
        solved.add(vertex);
        yield snapshot(`Solve ${vertex} from the results of its children.`, 2, { vertex });
        dp[vertex] = [];
        trace[vertex] = [];
        const childList = children[vertex] ?? [];
        for (let subset = 0; subset <= full; subset += 1) {
            activeSubset = subset;
            let current = new Map<number, Entry>();
            current.set(0, { cost: popcount(subset), states: [] });
            for (const child of childList) {
                const next = new Map<number, Entry>();
                for (const [union, entry] of current) {
                    for (let state = 0; state <= full; state += 1) {
                        let needCost = Number.POSITIVE_INFINITY;
                        for (let need = 0; need <= full; need += 1) {
                            if ((need & ~subset) !== 0) continue;
                            const cost = dp[child]?.[state]?.[need] ?? Number.POSITIVE_INFINITY;
                            if (cost < needCost) needCost = cost;
                        }
                        if (!Number.isFinite(needCost)) continue;
                        const merged = union | state;
                        const total = entry.cost + needCost;
                        const existing = next.get(merged);
                        const states = [...entry.states, state];
                        if (
                            !existing ||
                            total < existing.cost ||
                            (total === existing.cost && states.join(",") < existing.states.join(","))
                        ) {
                            next.set(merged, { cost: total, states });
                        }
                    }
                }
                current = next;
            }
            const row: Array<Entry | undefined> = [];
            for (const [union, entry] of current) row[union] = entry;
            trace[vertex]![subset] = row;
            const costs: number[] = new Array(full + 1).fill(Number.POSITIVE_INFINITY);
            for (const [union, entry] of current) {
                const need = full ^ (subset | union);
                costs[need] = Math.min(costs[need] as number, entry.cost);
            }
            dp[vertex]![subset] = costs;
            const bestNeed = costs.indexOf(Math.min(...costs));
            yield snapshot(
                `With ${vertex}:${subsetName(subset, colors)}, the cheapest completion needs ${subsetName(bestNeed, colors)} from the parent.`,
                3,
                { vertex, subset, need: bestNeed, cost: costs[bestNeed] ?? null },
            );
        }
        const bestSubset = dp[vertex]!.reduce((best, row, subset) => {
            const value = Math.min(...row);
            return value < best.value ? { subset, value } : best;
        }, { subset: 0, value: Number.POSITIVE_INFINITY });
        yield snapshot(
            `Record the DP row for ${vertex}; its best local state is ${subsetName(bestSubset.subset, colors)}.`,
            4,
            { vertex, bestSubset: bestSubset.subset, bestCost: Number.isFinite(bestSubset.value) ? bestSubset.value : null },
        );
    }

    const rootCosts = dp[root] ?? [];
    let rootSubset = 0;
    let rootCost = Number.POSITIVE_INFINITY;
    for (let subset = 0; subset <= full; subset += 1) {
        const value = rootCosts[subset]?.[0] ?? Number.POSITIVE_INFINITY;
        if (value < rootCost) {
            rootCost = value;
            rootSubset = subset;
        }
    }
    active = root;
    activeSubset = rootSubset;
    yield snapshot(
        `At the root ${root}, the parent offers nothing, so choose ${subsetName(rootSubset, colors)} with cost ${rootCost}.`,
        5,
        { root, rootSubset, rootCost: Number.isFinite(rootCost) ? rootCost : null },
    );

    const assignment: Record<string, number> = {};
    const need: Record<string, number> = {};
    assignment[root] = rootSubset;
    need[root] = 0;
    const walk = [root];
    while (walk.length > 0) {
        const vertex = walk.shift() as string;
        const subset = assignment[vertex] as number;
        const required = need[vertex] as number;
        const union = full ^ (subset | required);
        const entry = trace[vertex]?.[subset]?.[union];
        (children[vertex] ?? []).forEach((child, index) => {
            const state = entry?.states[index] ?? 0;
            let bestNeed = 0;
            let bestCost = Number.POSITIVE_INFINITY;
            for (let candidate = 0; candidate <= full; candidate += 1) {
                if ((candidate & ~subset) !== 0) continue;
                const cost = dp[child]?.[state]?.[candidate] ?? Number.POSITIVE_INFINITY;
                if (cost < bestCost) {
                    bestCost = cost;
                    bestNeed = candidate;
                }
            }
            assignment[child] = state;
            need[child] = bestNeed;
            walk.push(child);
        });
    }

    active = null;
    solved.clear();
    for (const label of ids) solved.add(label);
    yield snapshot(
        `Done: rainbow domination number ${rootCost}. Assignment: ${ids.map((label) => `${label}:${subsetName(assignment[label] ?? 0, colors)}`).join(", ")}.`,
        6,
        {
            cost: Number.isFinite(rootCost) ? rootCost : null,
            assignment: { ...assignment },
        },
        assignment,
    );
}

const module: AlgorithmModule = {
    id: "tree-rainbow-domination-dp",
    name: "Tree Rainbow Domination DP",
    category: "tree",
    complexity: { time: "O(n * 4^r * 2^r)", space: "O(n * 4^r)" },
    defaultInput: { edges: DEFAULT_EDGES, root: "A", colors: 2 },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree, choose a root, and set the number of colors r",
        "order the vertices children-before-parents",
        "for each vertex v, consider every assigned subset S",
        "combine child states T whose remaining needs are covered by S",
        "record the cheapest cost and the colors v still needs from its parent",
        "at the root require no remaining needs and take the minimum",
        "done: report the rainbow domination number and an assignment",
    ],
    education: {
        intuition:
            "Ordinary domination asks one chosen vertex to cover its neighborhood. Rainbow domination asks each vertex to be covered once per color, and a vertex may carry several colors at once. The cost counts colors, not vertices. On a tree, everything a subtree cannot cover for itself has to come from the parent, so a DP that remembers both the assigned subset and the missing colors is enough.",
        invariants: [
            "A child's need mask is always disjoint from its assigned subset.",
            "A child is attached only when its need mask is a subset of the parent's assigned colors.",
            "The need mask of v equals the colors missing from both v and the union of its children.",
        ],
        correctness:
            "For a fixed assignment at v, the children are independent once we know their assigned subsets and their needs, and a child can be satisfied exactly when its needs lie inside v's subset. The combination tracks the union of child subsets, so the colors v still lacks are precisely the complement of v's subset and that union. Taking the minimum over all subsets and need masks therefore computes the optimum for each subtree. At the root no parent exists, so the need mask must be zero, and the reconstructed choices realize the stored cost.",
        complexityRationale:
            "Each vertex has 2^r assigned subsets and 2^r need masks. Combining a child iterates over the current union, the child subset, and the possible need masks, which is bounded by 2^r * 2^r * 2^r per subset, giving O(n * 4^r * 2^r) overall. The DP table and the trace each store 2^r * 2^r entries per vertex.",
        uses: [
            "Resource placement where each site needs several kinds of coverage",
            "Fault-tolerant sensor networks with redundant coverage requirements",
            "Teaching tree DP with subset states",
        ],
        references: [
            "Bresar, Henning, and Rall, Rainbow domination in graphs, Taiwanese Journal of Mathematics 2008",
            "Hedetniemi, Hedetniemi, and Slater, Domination in graphs: advanced topics, Marcel Dekker 1998",
        ],
        workedExample:
            "On a path A-B-C with two colors, one optimal assignment gives B both colors and leaves A and C empty. Every vertex sees both colors in its own set or a neighbor's set, for a total cost of 2. Giving each vertex one color costs 3, and leaving a vertex empty without a neighbor carrying both would fail.",
    },
};

export default module;
