/**
 * tree-k-center.ts - k-Center on a Tree by Greedy Covering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Place k centers on the vertices of a tree so that the farthest vertex from
 * its nearest center is as close as possible. For a fixed radius R, a bottom-up
 * greedy decides whether k centers can cover the tree: each subtree reports
 * its nearest center and its farthest uncovered vertex. If a center can reach
 * that vertex the subtree is covered; if an uncovered vertex sits exactly R
 * below, a center is forced at the current vertex. Binary search over R finds
 * the smallest feasible radius.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for O(log n) checks, each O(n)
 *   Space: O(n) for the tree, the traversal order, and the center list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices covered by a center are ORANGE (visited).
 *   - The vertex where a center is placed is GREEN (sorted).
 *   - The current radius being tested is shown in the description.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = { parentMap?: Record<string, string | null>; ids?: string[]; k?: number };

const DEFAULT_PARENTS: Record<string, string | null> = {
    A: null,
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "E",
    H: "G",
};

interface CheckResult {
    feasible: boolean;
    centers: string[];
    covered: string[];
    extraAtRoot: boolean;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawParentMap = task.parentMap ?? DEFAULT_PARENTS;
    const ids = task.ids ?? Object.keys(rawParentMap);
    const known = new Set(ids);
    const parentMap = new Map<string, string | null>();
    for (const id of ids) {
        const parent = rawParentMap[id] ?? null;
        parentMap.set(id, parent !== null && known.has(parent) ? parent : null);
    }
    breakParentCycles(parentMap);
    const requestedK = typeof task.k === "number" ? Math.floor(task.k) : 2;
    const k = Math.max(0, requestedK);
    const n = ids.length;

    const children = new Map<string, string[]>();
    for (const id of ids) children.set(id, []);
    for (const [id, parent] of parentMap) {
        if (parent !== null) children.get(parent)?.push(id);
    }
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id);
            return parent === null || parent === undefined;
        }) ??
        ids[0] ??
        "";

    const postorder: string[] = [];
    const visit = (vertex: string): void => {
        for (const child of children.get(vertex) ?? []) visit(child);
        postorder.push(vertex);
    };
    if (root !== "") visit(root);

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);

    let step = 0;
    const snapshot = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        for (const node of nodes) node.state = states.get(node.id) ?? "unvisited";
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                vertexCount: n,
                k,
                ...extra,
            },
        };
    };

    yield snapshot(new Map(), `k-center on ${n} vertices with k = ${k}.`, 0);
    step += 1;

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "An empty tree needs no center.",
            codeLineNumber: 7,
            layout: "tree",
            meta: { radius: 0, centers: [], k, centerCount: 0 },
        };
        return;
    }

    yield snapshot(
        new Map(),
        "A radius R is feasible when k centers cover every vertex within distance R.",
        1,
        { radius: -1 },
    );
    step += 1;

    const check = (radius: number): CheckResult => {
        const nearest = new Map<string, number>();
        const farthest = new Map<string, number>();
        const centers: string[] = [];
        const covered: string[] = [];
        for (const vertex of postorder) {
            let near = Number.POSITIVE_INFINITY;
            let far = 0;
            for (const child of children.get(vertex) ?? []) {
                near = Math.min(near, (nearest.get(child) ?? Number.POSITIVE_INFINITY) + 1);
                far = Math.max(far, (farthest.get(child) ?? Number.NEGATIVE_INFINITY) + 1);
            }
            if (near + far <= radius) {
                far = Number.NEGATIVE_INFINITY;
                covered.push(vertex);
            }
            if (far === radius) {
                centers.push(vertex);
                near = 0;
                far = Number.NEGATIVE_INFINITY;
            }
            nearest.set(vertex, near);
            farthest.set(vertex, far);
        }
        let extraAtRoot = false;
        if ((farthest.get(root) ?? Number.NEGATIVE_INFINITY) >= 0) {
            centers.push(root);
            extraAtRoot = true;
        }
        return { feasible: centers.length <= k, centers, covered, extraAtRoot };
    };

    if (k === 0) {
        yield snapshot(
            new Map(),
            "With zero centers nothing can be covered, so no finite radius is feasible.",
            7,
            { radius: -1, centers: [], centerCount: 0 },
        );
        return;
    }

    let low = 0;
    let high = n - 1;
    let bestRadius = high;
    let bestCenters: string[] = [];
    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        yield snapshot(new Map(), `Binary search: test radius ${mid}.`, 2, {
            radius: mid,
            low,
            high,
        });
        step += 1;

        const result = check(mid);
        yield snapshot(
            new Map(
                result.covered.map((vertex): [string, EntityState] => [
                    `node-${vertex}`,
                    "visited",
                ]),
            ),
            `Bottom-up check at radius ${mid}: ${result.covered.length} vertex(es) covered by a center.`,
            3,
            { radius: mid, covered: result.covered.length },
        );
        step += 1;

        if (result.covered.length > 0) {
            yield snapshot(
                new Map([[`node-${result.covered[0] ?? ""}`, "comparing"]]),
                "The nearest center reached the farthest uncovered vertex, so that subtree is covered.",
                4,
                { radius: mid },
            );
            step += 1;
        }

        for (const center of result.centers) {
            yield snapshot(
                new Map([[`node-${center}`, "sorted"]]),
                `Place a center at ${center} (${result.centers.length} total).`,
                5,
                { radius: mid, center },
            );
            step += 1;
        }

        yield snapshot(
            new Map([[`node-${root}`, result.extraAtRoot ? "sorted" : "visited"]]),
            result.extraAtRoot
                ? `After the root, place a final center at ${root}.`
                : "The root is already covered, so no extra center is needed.",
            6,
            { radius: mid, center: result.extraAtRoot ? root : "" },
        );
        step += 1;

        if (result.feasible) {
            bestRadius = mid;
            bestCenters = result.centers;
            high = mid - 1;
        } else {
            low = mid + 1;
        }
    }

    const finalStates = new Map<string, EntityState>();
    for (const id of ids) finalStates.set(`node-${id}`, "visited");
    for (const center of bestCenters) finalStates.set(`node-${center}`, "sorted");
    yield snapshot(
        finalStates,
        `Done: k = ${k} centers [${bestCenters.join(", ")}] cover the tree within radius ${bestRadius}.`,
        7,
        {
            radius: bestRadius,
            centers: bestCenters,
            centerCount: bestCenters.length,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Covering with a fixed radius is easy on a tree: work from the leaves up and place a center only when an uncovered vertex would otherwise be too far. Binary search on the radius turns that test into the optimal k-center solution.",
        invariants: [
            "A subtree is summarized by its nearest center and its farthest uncovered vertex.",
            "A center placed at a vertex covers every uncovered vertex at distance at most R in its subtree.",
            "The greedy uses the minimum number of centers for a feasible radius.",
        ],
        correctness:
            "When an uncovered vertex is exactly R below a vertex, any solution must put a center within R of it, and placing the center at the current vertex is at least as good for the rest of the tree as placing it lower. Induction on the postorder shows the greedy never uses more centers than an optimal solution. Binary search then returns the smallest radius achievable with k centers.",
        complexityRationale:
            "One feasibility check visits every vertex once, so it is O(n). The radius ranges from 0 to n-1, so binary search performs O(log n) checks for O(n log n) time. The traversal order, nearest and farthest maps, and center list use O(n) space.",
        uses: [
            "Locating emergency facilities on road or pipeline trees",
            "Placing servers or warehouses in hierarchical networks",
            "Clustering points when the metric is a tree distance",
        ],
        references: [
            "Kariv and Hakimi, An algorithmic approach to network location problems, SIAM Journal on Applied Mathematics, 1979",
            "Hochbaum and Shmoys, A best possible heuristic for the k-center problem, Mathematics of Operations Research, 1985",
        ],
        workedExample:
            "For a path of eight vertices with k = 2, radius 2 is feasible by placing centers at positions 2 and 6, while radius 1 cannot cover all eight vertices with two centers.",
    },
    id: "tree-k-center",
    name: "Tree k-Center",
    category: "tree",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        parentMap: DEFAULT_PARENTS,
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
        k: 2,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and build child lists",
        "a radius R is feasible if k centers can cover every vertex within distance R",
        "binary search the smallest feasible radius R",
        "check feasibility bottom-up: track the nearest center below and the farthest uncovered vertex",
        "if the nearest center covers the farthest uncovered vertex, mark the subtree covered",
        "if an uncovered vertex sits exactly R below, place a center here",
        "after the root, place one more center if anything is still uncovered",
        "done: report the radius, the centers, and the covering distance",
    ],
};

export default module;
