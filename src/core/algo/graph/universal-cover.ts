/**
 * universal-cover.ts - Universal Covering Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The universal cover of a connected graph is the tree obtained by unfolding
 * every cycle, so that it is simply connected and projects onto the original
 * graph. Its vertices can be taken as non-backtracking walks from a root,
 * because each such walk is the unique reduced representative of a homotopy
 * class. Expanding a lift means stepping to any neighbor except the one just
 * left. A depth limit keeps the infinite tree finite for display.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N * D) for N lifts and maximum degree D
 *   Space: O(N) for the lifts, their parent links, and the displayed tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The newest lifts are PINK (comparing); older lifts are ORANGE (visited).
 *   - The root stays YELLOW (highlight) throughout.
 *   - Each node label is the vertex where its walk ends.
 */
import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Input {
    edges?: Array<[string, string]>;
    root?: string;
    depth?: number;
}

const FALLBACK: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "A"],
];

interface Lift {
    walk: number[];
    parent: number;
    level: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : FALLBACK;
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string")
            continue;
        const [a, b] = entry;
        if (a === b) continue;
        const key = [a, b].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push([a, b]);
    }
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    if (labels.length === 0) labels.push("A");
    const index = new Map(labels.map((label, i) => [label, i]));
    const adjacency: number[][] = Array.from({ length: labels.length }, () => []);
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        adjacency[i]?.push(j);
        adjacency[j]?.push(i);
    }
    const rootLabel =
        typeof task.root === "string" && index.has(task.root) ? task.root : (labels[0] as string);
    const root = index.get(rootLabel) ?? 0;
    const depth =
        typeof task.depth === "number" ? Math.max(1, Math.min(5, Math.floor(task.depth))) : 3;
    const cap = 80;

    const lifts: Lift[] = [{ walk: [root], parent: -1, level: 0 }];
    const levels: number[] = [1];
    let capped = false;

    let step = 0;
    const snap = (
        description: string,
        line: number,
        newestLevel: number,
        meta: Record<string, MetaValue>,
        done = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = lifts.map((lift, i) => {
            const endpoint = lift.walk[lift.walk.length - 1] ?? root;
            let state: EntityState = "visited";
            if (!done && lift.level === newestLevel) state = "comparing";
            if (!done && lift.level === 0) state = "highlight";
            if (done) state = "sorted";
            return {
                id: `lift-${i}`,
                type: "node",
                label: labels[endpoint] ?? "",
                value: lift.walk.map((v) => labels[v]).join(""),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    level: lift.level,
                    walk: lift.walk.map((v) => labels[v]).join("-"),
                    parent: lift.parent,
                },
            };
        });
        const edges: VisualEdge[] = lifts
            .map((lift, i) => ({ lift, i }))
            .filter(({ lift }) => lift.parent >= 0)
            .map(({ lift, i }) => ({
                id: `lift-edge-${lift.parent}-${i}`,
                sourceId: `lift-${lift.parent}`,
                targetId: `lift-${i}`,
                label: "",
                state: !done && lift.level === newestLevel ? "comparing" : done ? "sorted" : "idle",
                directed: false,
            }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Start at the root ${rootLabel} with the empty walk; the universal cover is built by unfolding.`,
        0,
        0,
        { nodes: lifts.length, edges: 0, depth },
    );

    const degreeSummary = labels
        .map((label, v) => `${label}:${adjacency[v]?.length ?? 0}`)
        .join(", ");
    yield snap(
        `Remember the previous vertex of every lift so the next step cannot undo the last edge. Degrees are ${degreeSummary}.`,
        1,
        0,
        { nodes: lifts.length, edges: 0, degrees: degreeSummary },
    );

    for (let level = 1; level <= depth; level += 1) {
        const frontier = lifts.filter((lift) => lift.level === level - 1);
        let created = 0;
        for (const lift of frontier) {
            const endpoint = lift.walk[lift.walk.length - 1] ?? root;
            const previous = lift.walk.length > 1 ? lift.walk[lift.walk.length - 2] : -1;
            for (const next of adjacency[endpoint] ?? []) {
                if (next === previous) continue;
                if (lifts.length >= cap) {
                    capped = true;
                    break;
                }
                const parent = lifts.indexOf(lift);
                lifts.push({ walk: [...lift.walk, next], parent, level });
                created += 1;
            }
            if (lifts.length >= cap) {
                capped = true;
                break;
            }
        }
        levels[level] = created;
        if (created === 0) {
            yield snap(
                capped
                    ? `Level ${level}: the ${cap}-lift cap stopped expansion before every branch was unfolded.`
                    : `Level ${level}: every branch has collapsed; the cover is complete.`,
                4,
                level,
                {
                    nodes: lifts.length,
                    edges: lifts.length - 1,
                    level,
                    capped,
                },
            );
            break;
        }
        yield snap(
            `Level ${level}: expand ${frontier.length} lift(s) away from the previous vertex, creating ${created} new lift(s).`,
            2,
            level,
            { nodes: lifts.length, edges: lifts.length - 1, level, created },
        );
        yield snap(
            `Record the ${created} new lift(s) as children of the lifts they came from; the new edges keep the structure a tree.`,
            3,
            level,
            { nodes: lifts.length, edges: lifts.length - 1, level, created },
        );
    }

    yield snap(
        capped
            ? `Stopped at the ${cap}-lift cap before depth ${depth}; the unfolded subtree is partial.`
            : `Reached the requested depth ${depth}: stop expanding and keep the finite subtree.`,
        4,
        depth,
        { nodes: lifts.length, edges: lifts.length - 1, depth, capped },
    );

    yield snap(
        capped
            ? `Done: ${lifts.length} lifts and ${lifts.length - 1} edges form a partial tree (cap ${cap}); deeper lifts were not unfolded.`
            : `Done: ${lifts.length} lifts and ${lifts.length - 1} edges form a tree that locally looks like the original graph.`,
        5,
        depth,
        {
            nodes: lifts.length,
            edges: lifts.length - 1,
            levels,
            root: rootLabel,
            depth,
            tree:
                lifts.length - 1 ===
                lifts.reduce((count, lift) => count + (lift.parent >= 0 ? 1 : 0), 0),
        },
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A covering space spreads each vertex into several copies so that cycles can be unwound. The universal cover is the largest such spread: it is a tree, it projects onto the original graph, and every closed walk becomes a path between different copies. Walking without immediately reversing an edge is exactly how you keep track of which copy you are in.",
        invariants: [
            "Every lift is a walk with no immediate backtracking, so it represents a distinct homotopy class.",
            "Each new lift has exactly one parent, so the number of edges is always one less than the number of lifts.",
            "The endpoint of a lift is the vertex it projects to in the original graph.",
        ],
        correctness:
            "Reduced walks in a graph are unique representatives of homotopy classes because the fundamental group of a graph is free. Two lifts are adjacent exactly when one extends the other by a non-backtracking step, and every lift except the root has a unique parent, so the construction is a connected acyclic graph. Truncating at a fixed depth therefore produces a finite subtree of the true universal cover with no spurious identifications.",
        complexityRationale:
            "Each lift is expanded once, and expanding it scans the neighbors of its endpoint, so the work is proportional to the number of lifts times the maximum degree. Storing the walk prefix, the parent, and the level per lift is linear in the number of lifts.",
        uses: [
            "Unwrapping periodic structures in crystallography and network analysis",
            "Reasoning about the fundamental group of a graph in topology",
            "Lifting a problem on a cyclic network to a tree where it is easier",
        ],
        references: [
            "Hatcher, Algebraic Topology, Section 1.3",
            "Stallings, Topology of Finite Graphs, 1983",
        ],
        workedExample:
            "On the four-cycle A-B-C-D-A, the root A has two lifts at level one, B and D. Each of those has one child, C, and the two C lifts are distinct copies of the same vertex. The cover is an infinite line with A at its center, which is exactly what happens when the single cycle is cut open.",
    },
    id: "universal-cover",
    name: "Universal Covering Tree",
    category: "graph",
    complexity: { time: "O(N D)", space: "O(N)" },
    defaultInput: {
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["C", "D"],
            ["D", "A"],
        ],
        root: "A",
        depth: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start at the root with the empty walk",
        "for each lift remember the last vertex so the next step cannot undo it",
        "expand every lift to all neighbors except the previous vertex",
        "record each new lift as a child of the lift it came from",
        "repeat until the requested depth is reached",
        "done: the unfolded graph is a tree that locally looks like the original",
    ],
};

export default module;
