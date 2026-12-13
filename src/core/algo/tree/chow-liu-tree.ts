/**
 * chow-liu-tree.ts - Learn a tree-structured dependency model from samples.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Chow and Liu showed that the maximum-likelihood tree-shaped graphical model
 * is the maximum spanning tree of the pairwise mutual information matrix.
 * Mutual information measures how much knowing one variable reduces the
 * uncertainty about another. Kruskal's rule then keeps the strongest pairs
 * that do not create a cycle, leaving exactly V - 1 edges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2 S + V^2 log V) - V is variables, S is sample rows
 *   Space: O(V^2 + S) for the weights, the edges, and the samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair whose mutual information is being estimated is YELLOW (comparing).
 *   - Accepted tree edges are CYAN (path).
 *   - Rejected edges are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Mutual information is zero for independent variables and positive otherwise.
 *   - Kruskal accepts an edge exactly when its endpoints are in different components.
 *   - The result always has V - 1 edges and no cycle.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeTreeNodes } from "./tree-util";

interface Task {
    variables?: string[];
    samples?: number[][];
}

const DEFAULT_VARIABLES = ["A", "B", "C", "D"];
const DEFAULT_SAMPLES = [
    [0, 0, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
    [1, 1, 0, 0],
    [1, 1, 1, 0],
    [1, 1, 0, 1],
    [0, 0, 0, 0],
    [1, 1, 1, 0],
    [0, 0, 0, 1],
    [1, 1, 0, 0],
];

function cleanVariables(raw: unknown): string[] | null {
    if (!Array.isArray(raw)) {
        return null;
    }
    const out: string[] = [];
    for (const item of raw) {
        if (typeof item !== "string" || item.length === 0) {
            return null;
        }
        out.push(item);
    }
    if (out.length < 2 || out.length > 6 || new Set(out).size !== out.length) {
        return null;
    }
    return out;
}

function cleanSamples(raw: unknown, width: number): number[][] | null {
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > 200) {
        return null;
    }
    const out: number[][] = [];
    for (const row of raw) {
        if (!Array.isArray(row) || row.length !== width) {
            return null;
        }
        const clean: number[] = [];
        for (const cell of row) {
            if (typeof cell !== "number" || !Number.isFinite(cell)) {
                return null;
            }
            clean.push(cell);
        }
        out.push(clean);
    }
    return out;
}

function mutualInformation(xs: number[], ys: number[]): number {
    const n = xs.length;
    if (n === 0) {
        return 0;
    }
    const joint = new Map<string, number>();
    const px = new Map<number, number>();
    const py = new Map<number, number>();
    for (let index = 0; index < n; index += 1) {
        const x = xs[index] ?? 0;
        const y = ys[index] ?? 0;
        const key = `${x}|${y}`;
        joint.set(key, (joint.get(key) ?? 0) + 1);
        px.set(x, (px.get(x) ?? 0) + 1);
        py.set(y, (py.get(y) ?? 0) + 1);
    }
    let mi = 0;
    for (const [key, count] of joint) {
        const [xRaw, yRaw] = key.split("|");
        const x = Number(xRaw);
        const y = Number(yRaw);
        const pxy = count / n;
        const pxx = (px.get(x) ?? 0) / n;
        const pyy = (py.get(y) ?? 0) / n;
        if (pxy > 0 && pxx > 0 && pyy > 0) {
            mi += pxy * Math.log2(pxy / (pxx * pyy));
        }
    }
    return mi;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const variables = cleanVariables(task.variables) ?? DEFAULT_VARIABLES;
    const samples = cleanSamples(task.samples, variables.length) ?? DEFAULT_SAMPLES;
    const count = variables.length;

    const columns = variables.map((_, index) => samples.map((row) => row[index] ?? 0));

    interface Pair {
        u: number;
        v: number;
        mi: number;
    }
    const pairs: Pair[] = [];
    for (let u = 0; u < count; u += 1) {
        for (let v = u + 1; v < count; v += 1) {
            pairs.push({ u, v, mi: mutualInformation(columns[u] ?? [], columns[v] ?? []) });
        }
    }

    const edgeId = (u: number, v: number): string => `edge-${variables[u]}-${variables[v]}`;
    const edgeState = new Map<string, EntityState>();
    const pairEdges: VisualEdge[] = pairs.map((pair) => ({
        id: edgeId(pair.u, pair.v),
        sourceId: `node-${variables[pair.u]}`,
        targetId: `node-${variables[pair.v]}`,
        label: pair.mi.toFixed(3),
        state: "idle",
        directed: false,
    }));

    const dsu = Array.from({ length: count }, (_, index) => index);
    const find = (x: number): number => {
        let root = x;
        while (dsu[root] !== root) {
            root = dsu[root] ?? root;
        }
        let cursor = x;
        while (dsu[cursor] !== root) {
            const next = dsu[cursor] ?? root;
            dsu[cursor] = root;
            cursor = next;
        }
        return root;
    };

    const treeParent: Array<number | null> = Array.from({ length: count }, () => null);
    const stateOf = new Map<string, EntityState>(variables.map((name) => [name, "idle"]));
    const accepted: Pair[] = [];
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const parentMap = new Map<string, string | null>();
        for (let index = 0; index < count; index += 1) {
            const parent = treeParent[index];
            parentMap.set(variables[index] ?? `v${index}`, parent === null ? null : (variables[parent] ?? null));
        }
        return {
            stepNumber: step,
            entities: makeTreeNodes(parentMap, variables).map((node) => ({
                ...node,
                state: stateOf.get(node.label) ?? "idle",
                metadata: { ...node.metadata, index: variables.indexOf(node.label) },
            })),
            edges: pairEdges.map((edge) => ({ ...edge, state: edgeState.get(edge.id) ?? "idle" })),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
    };

    yield snapshot("Read the sample rows and treat every column as one variable.", 0, {
        variables: [...variables],
        samples: samples.length,
    });
    step += 1;
    for (const pair of pairs) {
        const id = edgeId(pair.u, pair.v);
        edgeState.set(id, "comparing");
        yield snapshot(
            `Mutual information between ${variables[pair.u]} and ${variables[pair.v]} is ${pair.mi.toFixed(3)}.`,
            1,
            { pair: `${variables[pair.u]}-${variables[pair.v]}`, mi: pair.mi },
        );
        edgeState.set(id, "idle");
        step += 1;
    }

    const sorted = [...pairs].sort((left, right) => right.mi - left.mi || left.u - right.u || left.v - right.v);
    yield snapshot(
        `Sort the pairs by weight: ${sorted.map((pair) => `${variables[pair.u]}-${variables[pair.v]}`).join(", ")}.`,
        2,
        { order: sorted.map((pair) => `${variables[pair.u]}-${variables[pair.v]}`) },
    );
    step += 1;

    for (const pair of sorted) {
        const id = edgeId(pair.u, pair.v);
        const ru = find(pair.u);
        const rv = find(pair.v);
        if (ru !== rv) {
            dsu[rv] = ru;
            treeParent[rv] = ru;
            accepted.push(pair);
            edgeState.set(id, "path");
            stateOf.set(variables[pair.u] ?? "", "sorted");
            stateOf.set(variables[pair.v] ?? "", "sorted");
            yield snapshot(
                `Accept ${variables[pair.u]}-${variables[pair.v]} (weight ${pair.mi.toFixed(3)}); components merge.`,
                3,
                { accepted: accepted.length, edge: `${variables[pair.u]}-${variables[pair.v]}` },
            );
            step += 1;
        } else {
            edgeState.set(id, "error");
            yield snapshot(
                `Skip ${variables[pair.u]}-${variables[pair.v]}: both endpoints are already connected.`,
                4,
                { edge: `${variables[pair.u]}-${variables[pair.v]}` },
            );
            step += 1;
        }
    }

    yield snapshot(`The tree has ${accepted.length} edges, which is V minus one, so the scan is complete.`, 5, {
        accepted: accepted.length,
    });
    step += 1;

    for (const name of variables) {
        stateOf.set(name, "sorted");
    }
    const total = accepted.reduce((sum, pair) => sum + pair.mi, 0);
    yield snapshot(
        `Dependency tree: ${accepted.map((pair) => `${variables[pair.u]}-${variables[pair.v]}`).join(", ")} with total weight ${total.toFixed(3)}.`,
        6,
        {
            edges: accepted.map((pair) => `${variables[pair.u]}-${variables[pair.v]}`),
            total,
            variables: [...variables],
        },
    );
}

const module: AlgorithmModule = {
    id: "chow-liu-tree",
    name: "Chow-Liu Tree",
    category: "tree",
    complexity: { time: "O(V² S + V² log V)", space: "O(V² + S)" },
    defaultInput: { variables: DEFAULT_VARIABLES, samples: DEFAULT_SAMPLES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the sample rows for every variable",
        "estimate pairwise mutual information from counts",
        "sort the variable pairs by mutual information",
        "accept an edge that joins two different components",
        "skip an edge whose endpoints are already connected",
        "stop once the tree has V minus one edges",
        "return the dependency tree",
    ],
    education: {
        intuition:
            "If two variables move together, knowing one tells you a lot about the other. Mutual information scores that shared information. The best tree-shaped model keeps the strongest links that still connect everything without a cycle, which is exactly a maximum spanning tree.",
        invariants: [
            "Every accepted edge joins two previously separate components.",
            "The accepted edges always form a forest with no cycle.",
            "After V - 1 acceptances the forest is a single spanning tree.",
        ],
        correctness:
            "For tree-shaped distributions the log-likelihood decomposes into a sum of pairwise mutual information terms, so maximizing it is the same as maximizing the total weight of the tree. Kruskal's greedy rule is optimal for that task: the cut property guarantees that the heaviest edge crossing any cut belongs to some maximum spanning tree, and the algorithm only adds edges that cross a cut between two components. It stops with V - 1 edges, which is a spanning tree, and no heavier spanning tree exists.",
        complexityRationale:
            "Estimating one mutual information value scans the S sample rows, and there are V(V-1)/2 pairs, giving O(V^2 S). Sorting those pairs costs O(V^2 log V), and the union-find operations are near constant. Memory holds the sample table, the pair weights, and the V^2 edge list.",
        uses: [
            "Learning tree-structured probabilistic graphical models",
            "Building dependency trees for feature selection",
            "Constructing tree-augmented naive Bayes classifiers",
        ],
        references: [
            "Chow and Liu, Approximating Discrete Probability Distributions with Dependence Trees, IEEE Transactions on Information Theory 14(3), 1968",
            "Kruskal, On the Shortest Spanning Subtree of a Graph, Proceedings of the AMS 7, 1956",
        ],
        workedExample:
            "With four variables A, B, C, D and ten binary rows, suppose the estimated mutual information is 0.69 for A-B, 0.35 for B-C, 0.10 for A-C, and near zero for every pair involving D. Sorting puts A-B first, then B-C, then A-C, then the D pairs. Kruskal accepts A-B and B-C, rejects A-C because A and C are already connected through B, and accepts one D edge, leaving the tree A-B-C plus D.",
    },
};

export default module;
