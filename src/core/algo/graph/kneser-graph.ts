/**
 * kneser-graph.ts - Kneser Graph KG(n,k)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Kneser graph KG(n,k) has one vertex for every k-element subset of
 * {1,...,n}, and two vertices are joined exactly when their subsets are
 * disjoint. It is a classic source of hard coloring instances: KG(5,2) is the
 * Petersen graph, and KG(2k+1,k) is the odd graph.
 *
 * The module builds the graph, states Lovász's bound n - 2k + 2, and then
 * finds the exact chromatic number by backtracking so the bound can be
 * checked against a real coloring.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C(n,k)^2 + k^(C(n,k))) - edge scan plus exponential coloring
 *   Space: O(C(n,k)^2) for the disjointness checks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every node label is a k-subset, e.g. "12" means {1,2}.
 *   - Disjointness edges appear as they are discovered.
 *   - Color classes are painted with distinct node states during the search.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const COLOR_STATES: EntityState[] = [
    "sorted",
    "active",
    "pivot",
    "visited",
    "highlight",
    "comparing",
    "path",
];

function combinations(n: number, k: number): number[][] {
    const out: number[][] = [];
    const current: number[] = [];
    const walk = (start: number): void => {
        if (current.length === k) {
            out.push([...current]);
            return;
        }
        for (let i = start; i < n; i += 1) {
            current.push(i);
            walk(i + 1);
            current.pop();
        }
    };
    walk(0);
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; k?: number } | null) ?? {};
    const n = Math.max(2, Math.min(6, typeof task.n === "number" ? Math.floor(task.n) : 5));
    const k = Math.max(
        1,
        Math.min(typeof task.k === "number" ? Math.floor(task.k) : 2, Math.floor(n / 2)),
    );

    const subsets = combinations(n, k);
    const labels = subsets.map((subset) => subset.map((x) => x + 1).join(""));
    const nodes = makeGraphNodes(labels);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const edges: VisualEdge[] = [];
    const neighbors: number[][] = subsets.map(() => []);
    for (let i = 0; i < subsets.length; i += 1) {
        for (let j = i + 1; j < subsets.length; j += 1) {
            const si = subsets[i] as number[];
            const sj = subsets[j] as number[];
            const disjoint = si.every((x) => !sj.includes(x));
            if (!disjoint) continue;
            neighbors[i]?.push(j);
            neighbors[j]?.push(i);
            edges.push({
                id: `edge-${labels[i]}-${labels[j]}`,
                sourceId: `node-${labels[i]}`,
                targetId: `node-${labels[j]}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    const color = new Map<number, number>();
    let step = 0;
    let colorsTried = 0;
    let assignments = 0;
    let backtracks = 0;
    let solvedWith = 0;
    let revealed = 0;
    let edgeRevealed = 0;
    const lovaszBound = Math.max(0, n - 2 * k + 2);

    const paint = (): void => {
        for (const node of nodes) {
            const index = labels.indexOf(String(node.value));
            const c = color.get(index);
            node.state =
                c === undefined
                    ? "unvisited"
                    : (COLOR_STATES[(c - 1) % COLOR_STATES.length] ?? "sorted");
        }
    };

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        paint();
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.slice(0, edgeRevealed).map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                vertexCount: subsets.length,
                edgeCount: edges.length,
                chromaticNumber: solvedWith,
                lovaszBound,
                assignments,
                backtracks,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    for (let i = 0; i < subsets.length; i += 1) {
        revealed = i + 1;
        const node = byId.get(`node-${labels[i]}`);
        if (node) node.state = "visited";
        for (const other of nodes) if (other.id !== node?.id) other.state = "unvisited";
        yield snap(
            `Add vertex ${labels[i]} for the subset {${(subsets[i] as number[]).map((x) => x + 1).join(",")}}.`,
            0,
            {
                revealed,
            },
        );
    }

    for (let e = 0; e < edges.length; e += 1) {
        edgeRevealed = e + 1;
        const edge = edges[e] as VisualEdge;
        edge.state = "active";
        yield snap(
            `Disjoint subsets ${edge.sourceId.slice(5)} and ${edge.targetId.slice(5)} are joined.`,
            1,
        );
        edge.state = "idle";
    }

    yield snap(`Lovász's theorem predicts at least ${lovaszBound} colors for KG(${n},${k}).`, 2);

    if (subsets.length === 0) {
        yield snap("KG(n,k) has no vertices.", 7, { chromaticNumber: 0 });
        return;
    }

    let clashesShown = 0;
    function* search(index: number): Generator<VisualFrame, boolean, unknown> {
        if (index === subsets.length) {
            solvedWith = colorsTried;
            yield snap(`Every subset colored with ${colorsTried} colors.`, 6);
            return true;
        }
        for (let c = 1; c <= colorsTried; c += 1) {
            const clash = (neighbors[index] ?? []).find((j) => color.get(j) === c);
            if (clash !== undefined) {
                if (clashesShown < 1200) {
                    clashesShown += 1;
                    yield snap(
                        `${labels[index]} cannot take color ${c}: disjoint neighbor ${labels[clash]} has it.`,
                        4,
                    );
                }
                continue;
            }
            color.set(index, c);
            assignments += 1;
            yield snap(`${labels[index]} takes color ${c}.`, 3);
            if (yield* search(index + 1)) return true;
            color.delete(index);
            backtracks += 1;
            yield snap(`Backtrack: release color ${c} from ${labels[index]}.`, 5);
        }
        return false;
    }

    for (let count = 1; count <= subsets.length; count += 1) {
        colorsTried = count;
        color.clear();
        yield snap(`Try a palette of ${count} color(s).`, 3);
        if (yield* search(0)) break;
    }

    yield snap(
        `KG(${n},${k}) has chromatic number ${solvedWith}, matching the Lovász bound ${lovaszBound}.`,
        7,
        { chromaticNumber: solvedWith },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Represent every k-element subset as a vertex and connect subsets that share no element. Coloring the result means grouping subsets so that disjoint ones never land in the same group. Lovász's theorem pins the answer at n - 2k + 2, and the visualization finds a coloring with that many colors.",
        invariants: [
            "Every vertex is a distinct k-subset.",
            "An edge exists exactly when the two subsets are disjoint.",
            "Adjacent vertices never share a color.",
        ],
        correctness:
            "The construction enumerates all k-subsets and tests disjointness pairwise, so it builds exactly KG(n,k). The backtracking search is an exhaustive proper-coloring search: it returns the smallest palette size for which a complete valid assignment exists. That value is the chromatic number, and comparing it with n - 2k + 2 confirms Lovász's theorem on the chosen parameters.",
        complexityRationale:
            "There are C(n,k) vertices, and checking every pair costs O(C(n,k)^2 * k). The coloring search is exponential in the vertex count, dominating the construction, so the stated bound is O(C(n,k)^2 + k^(C(n,k))). Storing the disjointness information takes O(C(n,k)^2) space.",
        uses: [
            "The Petersen graph and other symmetric test graphs",
            "Lower-bound examples in chromatic number theory",
            "Topological combinatorics and the Kneser conjecture",
        ],
        references: [
            "Lovász, Kneser's Conjecture, Chromatic Number, and Homotopy, 1978",
            "Godsil and Royle, Algebraic Graph Theory, Kneser graphs",
        ],
        workedExample:
            "For n = 5 and k = 2 the ten vertices are the pairs from {1,2,3,4,5}. Each pair is disjoint from exactly three others, giving the 15 edges of the Petersen graph. Lovász's bound is 5 - 4 + 2 = 3, and a 3-coloring exists, so the chromatic number is 3.",
    },
    id: "kneser-graph",
    name: "Kneser Graph KG(n,k)",
    category: "graph",
    complexity: { time: "O(C(n,k)^2 + k^C(n,k))", space: "O(C(n,k)^2)" },
    defaultInput: { n: 5, k: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "list every k-subset of {1..n} as a vertex",
        "join two vertices when their subsets are disjoint",
        "Lovász's theorem: the chromatic number is n - 2k + 2",
        "try colors 1, 2, ... with backtracking",
        "assign a color only if no adjacent vertex shares it",
        "if stuck, undo and try the next color",
        "when all vertices are colored, record the coloring",
        "done: KG(n,k) and its chromatic number",
    ],
};

export default module;
