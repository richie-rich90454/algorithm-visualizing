/**
 * arborescence-packing.ts - Maximum Edge-Disjoint Arborescence Packing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An out-arborescence rooted at r is a spanning tree whose arcs all point away
 * from r. Edmonds' disjoint arborescences theorem asks how many of them can
 * share no arc, and states a min-max answer over partitions of the non-root
 * vertices. This demo makes the packing concrete on tiny graphs: it first
 * enumerates every arborescence, then backtracks over them to keep the largest
 * family that is pairwise arc-disjoint.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E * E) to enumerate and pack on small graphs
 *   Space: O(E + V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate subset under test is YELLOW (comparing).
 *   - Vertices reachable from the root in the candidate are BLUE (visited).
 *   - Arborescences already packed are CYAN (path).
 *   - The final best packing is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Edmonds' theorem is the directed cousin of Nash-Williams tree packing.
 *   - The exact search is exponential, but the graphs are deliberately tiny.
 */

import type {
    AlgorithmModule,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string]>;
    root?: string;
}

/**
 * The arborescence packing generator.
 *
 * @param input `{ vertices, edges, root }` with directed arcs `[from, to]`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices ?? ["r", "A", "B", "C"];
    const edgeList: Array<[string, string]> = task.edges ?? [
        ["r", "A"],
        ["r", "B"],
        ["A", "B"],
        ["B", "A"],
        ["A", "C"],
        ["B", "C"],
    ];
    const root = task.root ?? vertices[0] ?? "r";
    const n = vertices.length;

    const nodes = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: "unvisited" as const,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));

    const edges: VisualEdge[] = edgeList.map(([u, v], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: true,
    }));

    let step = 0;
    const candidates: number[][] = [];
    let best: number[][] = [];
    const current: number[][] = [];

    const frame = (
        description: string,
        line: number,
        options: {
            subset?: number[];
            reachable?: Set<string>;
            invalid?: boolean;
        } = {},
    ): VisualFrame => {
        const subset = new Set(options.subset ?? []);
        const packed = new Set(current.flat());
        const bestEdges = new Set(best.flat());
        const entities: VisualEntity[] = nodes.map((node) => {
            const label = String(node.label);
            let state: VisualEntity["state"] = "unvisited";
            if (options.reachable?.has(label)) {
                state = "visited";
            }
            if (label === root) {
                state = options.invalid ? "error" : "comparing";
            }
            return { ...node, state };
        });
        return {
            stepNumber: step,
            entities,
            edges: edges.map((edge, index) => ({
                ...edge,
                state: subset.has(index)
                    ? "comparing"
                    : packed.has(index)
                      ? "path"
                      : bestEdges.has(index)
                        ? "sorted"
                        : "idle",
            })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                best: best.length,
                current: current.length,
                candidates: candidates.length,
                subsetSize: subset.size,
            },
        };
    };

    function* combinations(start: number, chosen: number[]): Generator<number[], void, unknown> {
        if (chosen.length === n - 1) {
            yield [...chosen];
            return;
        }
        for (let index = start; index < edgeList.length; index += 1) {
            chosen.push(index);
            yield* combinations(index + 1, chosen);
            chosen.pop();
        }
    }

    for (const subset of combinations(0, [])) {
        yield frame(
            `Candidate subset {${subset.map((index) => edgeList[index]?.join("→")).join(", ")}}.`,
            0,
            { subset },
        );
        step += 1;

        const indegree = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
        for (const index of subset) {
            const edge = edgeList[index];
            if (edge) {
                indegree.set(edge[1], (indegree.get(edge[1]) ?? 0) + 1);
            }
        }
        const degreeOk =
            (indegree.get(root) ?? 0) === 0 &&
            vertices.every((vertex) => vertex === root || (indegree.get(vertex) ?? 0) === 1);

        yield frame(
            `Indegrees: ${vertices.map((vertex) => `${vertex}=${indegree.get(vertex) ?? 0}`).join(", ")}.`,
            1,
            { subset, invalid: !degreeOk },
        );
        step += 1;

        const reachable = new Set<string>([root]);
        if (degreeOk) {
            const stack = [root];
            while (stack.length > 0) {
                const vertex = stack.pop();
                if (!vertex) {
                    continue;
                }
                for (const index of subset) {
                    const edge = edgeList[index];
                    if (edge && edge[0] === vertex && !reachable.has(edge[1])) {
                        reachable.add(edge[1]);
                        stack.push(edge[1]);
                    }
                }
            }
        }

        const valid = degreeOk && reachable.size === n;
        yield frame(
            valid
                ? `Subset reaches all ${n} vertices from ${root}: it is an arborescence.`
                : `Subset is not a spanning arborescence (reaches ${reachable.size} of ${n}).`,
            2,
            { subset, reachable, invalid: !valid },
        );
        step += 1;

        if (valid) {
            candidates.push(subset);
            yield frame(`Recorded arborescence #${candidates.length}.`, 3, { subset });
            step += 1;
        }
    }

    const disjoint = (a: number[], b: number[]): boolean => {
        const used = new Set(b);
        return a.every((edge) => !used.has(edge));
    };

    const search = (position: number): void => {
        if (current.length + (candidates.length - position) <= best.length) {
            return;
        }
        if (position === candidates.length) {
            const improved = current.length > best.length;
            if (improved) {
                best = current.map((tree) => [...tree]);
            }
            pending.push(
                frame(
                    improved
                        ? `Leaf packing of size ${current.length}: new best.`
                        : `Leaf packing of size ${current.length}: best stays ${best.length}.`,
                    6,
                ),
            );
            return;
        }
        const candidate = candidates[position];
        if (!candidate) {
            return;
        }

        pending.push(
            frame(`Try arborescence #${position + 1} against the current packing.`, 4, {
                subset: candidate,
            }),
        );

        if (current.every((tree) => disjoint(candidate, tree))) {
            current.push(candidate);
            pending.push(
                frame(
                    `Disjoint: packing now holds ${current.length} arborescence(s).`,
                    5,
                    { subset: candidate },
                ),
            );
            search(position + 1);
            current.pop();
        }
        search(position + 1);
    };

    // The recursive search records frames in a queue so the generator can
    // yield them in order.
    const pending: VisualFrame[] = [];
    search(0);
    while (pending.length > 0) {
        const next = pending.shift();
        if (next) {
            // Renumber so frames stay sequential.
            next.stepNumber = step;
            step += 1;
            yield next;
        }
    }

    yield frame(
        `Done: maximum edge-disjoint arborescence packing has size ${best.length}.`,
        7,
        {},
    );
}

/** The arborescence packing module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A spanning arborescence needs one incoming arc for every non-root vertex. Asking for several edge-disjoint ones is a packing problem, and Edmonds' theorem answers it with a partition min-max: the number of packable arborescences is the smallest ratio of arcs entering the parts of any partition. Because the graphs here are tiny, the module simply lists every arborescence and searches for the largest pairwise disjoint family.",
        invariants: [
            "Every recorded arborescence has root indegree 0, every other vertex indegree 1, and reaches all vertices.",
            "The current packing is pairwise edge-disjoint at every step.",
            "The best packing is never larger than the number of recorded arborescences.",
        ],
        correctness:
            "The subset test exactly characterizes an out-arborescence: n-1 arcs, correct indegrees, and full reachability from the root. Backtracking explores every subfamily of the recorded arborescences, so it returns the largest disjoint one. Edmonds' theorem independently certifies that this maximum equals the partition minimum, which the test recomputes.",
        complexityRationale:
            "There are 2^E arc subsets and O(E) work per check, and the packing search is exponential in the number of arborescences, giving O(2^E E) time. Only the arc list and a few small sets are stored, so space is O(V + E).",
        uses: [
            "Routing and network design with protected directed paths",
            "Scheduling and matroid base packing",
            "Teaching the directed counterpart of tree packing",
        ],
        references: [
            "Edmonds, Edge-Disjoint Branchings, in Combinatorial Algorithms, 1973",
            "Frank, Connections in Combinatorial Optimization, Chapter 10",
            "Bang-Jensen and Gutin, Digraphs: Theory, Algorithms and Applications",
        ],
        workedExample:
            "With root r and arcs r→A, r→B, A→B, B→A, A→C, B→C, the six arcs split into {r→A, A→B, B→C} and {r→B, B→A, A→C}. Both are spanning arborescences and no arc repeats, so the packing size is 2. No partition of {A, B, C} certifies a smaller value.",
    },
    id: "arborescence-packing",
    name: "Arborescence Packing",
    category: "mst",
    complexity: { time: "O(2^E·E)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["r", "A", "B", "C"],
        edges: [
            ["r", "A"],
            ["r", "B"],
            ["A", "B"],
            ["B", "A"],
            ["A", "C"],
            ["B", "C"],
        ],
        root: "r",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "enumerate every subset of n-1 arcs as a candidate arborescence",
        "count indegrees: root must be 0, every other vertex 1",
        "check the subset reaches every vertex from the root",
        "record each valid subset as one arborescence",
        "for each recorded arborescence, try to add it to the packing",
        "if it is edge-disjoint from the packing, include it and recurse",
        "keep the packing with the largest number of arborescences",
        "done: report the maximum edge-disjoint arborescence packing",
    ],
};

export default module;
