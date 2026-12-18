/**
 * tree-metric-dimension.ts – Metric Dimension of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A resolving set is a set of vertices whose distance vectors distinguish
 * every vertex of the tree. The metric dimension is the size of a smallest
 * resolving set. For a tree it has a sharp structural description: a path
 * needs one landmark, and otherwise each exterior major vertex (a branching
 * vertex with terminal leaves) forces one fewer landmark than the number of
 * leaves that reach it first.
 *
 * The algorithm walks inward from every leaf until it meets the first vertex
 * of degree at least three, credits that leaf to that major vertex, and sums
 * (credited − 1) over the major vertices. The total equals the number of
 * leaves minus the number of exterior major vertices.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every leaf walk is charged to distinct tree edges
 *   Space: O(n) for the adjacency, credits, and path records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The leaf currently walking inward is YELLOW (comparing).
 *   - Vertices already credited are GREEN (sorted).
 *   - The exterior major vertex being credited is PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - For a path on at least two vertices the metric dimension is one.
 *   - For a star with k leaves it is k − 1.
 *   - A tree has metric dimension zero only when it is a single vertex.
 *   - The dimension is never more than the number of leaves minus one.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TreeInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "G",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const adjacency = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && adjacency.has(parent)) {
            adjacency.get(parent)?.push(id);
            adjacency.get(id)?.push(parent);
        }
    }

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    const degree = (v: string): number => adjacency.get(v)?.length ?? 0;
    const leaves = ids.filter((id) => degree(id) <= 1);

    yield snap(`Tree with ${ids.length} vertex(es); leaves are {${leaves.join(", ")}}.`, 0, {
        n: ids.length,
        leaves: leaves.length,
    });

    if (ids.length <= 1) {
        for (const node of nodes) node.state = "sorted";
        yield snap(
            ids.length === 0
                ? "Empty tree – metric dimension 0."
                : "One vertex – metric dimension 0.",
            3,
            { metricDimension: 0 },
        );
        yield snap("Done – a single vertex needs no landmark.", 4, { metricDimension: 0 });
        return;
    }

    const majors = ids.filter((id) => degree(id) >= 3);
    if (majors.length === 0) {
        for (const node of nodes) node.state = "sorted";
        yield snap(
            "No branching vertex: the tree is a path, so one landmark at an end resolves it.",
            3,
            {
                metricDimension: 1,
                leaves: leaves.length,
                majors: 0,
            },
        );
        yield snap("Done – the metric dimension of a path is 1.", 4, { metricDimension: 1 });
        return;
    }

    const credits = new Map<string, number>(majors.map((m) => [m, 0]));
    for (const leaf of leaves) {
        const trail: string[] = [leaf];
        const walked = new Set<string>([leaf]);
        let previous: string | null = null;
        let current = leaf;
        while (degree(current) < 3) {
            const next = (adjacency.get(current) ?? []).find((w) => w !== previous);
            if (next === undefined || walked.has(next)) break;
            previous = current;
            current = next;
            walked.add(current);
            trail.push(current);
        }
        for (const id of trail) {
            const node = nodeById.get(`node-${id}`);
            if (node) node.state = id === leaf ? "comparing" : "visited";
        }
        if (credits.has(current)) {
            credits.set(current, (credits.get(current) ?? 0) + 1);
            const major = nodeById.get(`node-${current}`);
            if (major) major.state = "pivot";
        }
        yield snap(`Leaf ${leaf} walks ${trail.join(" → ")} and is credited to ${current}.`, 1, {
            leaf,
            major: current,
            terminalLeaves: credits.get(current) ?? 0,
        });
    }

    let dimension = 0;
    for (const major of majors) {
        const terminal = credits.get(major) ?? 0;
        if (terminal > 0) {
            dimension += terminal - 1;
            const node = nodeById.get(`node-${major}`);
            if (node) node.state = "sorted";
            yield snap(
                `Exterior major vertex ${major} owns ${terminal} terminal leaf(ves): it contributes ${terminal - 1}.`,
                2,
                { major, terminalLeaves: terminal, contribution: terminal - 1 },
            );
        }
    }

    yield snap(`Sum of (terminal leaves − 1) over exterior major vertices gives ${dimension}.`, 3, {
        metricDimension: dimension,
        leaves: leaves.length,
        majors: majors.length,
    });

    for (const node of nodes) node.state = "sorted";
    yield snap(`Done – the metric dimension is ${dimension}.`, 4, { metricDimension: dimension });
}

const module: AlgorithmModule = {
    id: "tree-metric-dimension",
    name: "Tree Metric Dimension",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree and list its leaves",
        "walk from each leaf inward until a vertex of degree at least three",
        "credit that leaf to the first major vertex it meets",
        "a path needs one landmark; otherwise sum (credited leaves − 1)",
        "done: report the metric dimension",
    ],
    education: {
        intuition:
            "A landmark resolves two vertices when it is at different distances from them. Leaves are the hard vertices to tell apart, and in a tree each leaf can only be confused with another leaf hanging from the same branching vertex. One landmark per branching group, minus one because the last leaf is pinned down by the others, is therefore both necessary and sufficient.",
        invariants: [
            "Every leaf reaches exactly one vertex of degree at least three before any other major vertex.",
            "Two terminal leaves of the same major vertex have identical distances to every vertex outside their hanging subtree.",
            "The sum over exterior major vertices of (terminal leaves − 1) equals leaves − exterior major vertices.",
            "A path has no exterior major vertex and needs exactly one landmark.",
        ],
        correctness:
            "For an exterior major vertex v with t terminal leaves, any two of those leaves are indistinguishable by landmarks outside the branches at v, so at least t − 1 landmarks must sit in those branches. Choosing one landmark on all but one terminal path resolves every pair, because the unique path between any two vertices passes through at most one such hanging group. Hence the lower and upper bounds match. A path is resolved by either endpoint, and a single vertex needs nothing.",
        complexityRationale:
            "Each leaf walk advances along tree edges toward the interior. Walks from different leaves of the same major vertex share only the trunk, which is traversed once per leaf, so a simple bound is the number of leaves times the height. Charging each traversed edge to the leaf that first crosses it gives the tighter linear bound; the adjacency and credit tables both hold O(n) entries.",
        uses: [
            "Placing sensors so that every node has a unique distance signature",
            "Source detection in water and power distribution networks",
            "Robot localization on tree-shaped factory floors",
            "Comparing resolving-set variants in graph theory",
        ],
        references: [
            "P. J. Slater, Leaves of trees, Congressus Numerantium 14 (1975)",
            "F. Harary and R. A. Melter, On the metric dimension of a graph, Ars Combinatoria 2 (1976)",
            "G. Chartrand, L. Eroh, M. A. Johnson, and O. R. Oellermann, Resolvability in graphs and the metric dimension of a graph, Discrete Applied Mathematics 105 (2000)",
        ],
        workedExample:
            "On a star with center c and leaves l1, l2, l3, every leaf is terminal for c, so the dimension is 3 − 1 = 2. Landmarks l1 and l2 give c the vector (1, 1), l1 gives (0, 2), l2 gives (2, 0), and l3 gives (2, 2): all distinct. A path A-B-C-D has no major vertex and dimension 1, because A alone gives the distances 0, 1, 2, 3.",
    },
};

export default module;
