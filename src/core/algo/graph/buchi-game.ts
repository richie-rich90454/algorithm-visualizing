/**
 * buchi-game.ts – Solving Büchi Games with Attractors
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Büchi game is played on a finite directed graph by two players, Max and
 * Min, who own the vertices. A token walks the graph forever, and Max wins a
 * play when it visits her accepting set F infinitely often. Max wants to stay
 * inside F forever; Min wants to avoid F from some point on.
 *
 * The winning region is found by alternating attractors. First take the Max
 * attractor of F in the remaining game. If it covers everything, all of it is
 * winning. Otherwise Min can trap the play outside that attractor, so remove
 * the Min attractor of the remainder and repeat on the smaller game. Attractor
 * rules: a Max vertex enters if one successor enters, and a Min vertex enters
 * if all of its successors enter.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * (V + E))
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Accepting vertices are BLUE (visited).
 *   - Vertices added to the current attractor are YELLOW (comparing).
 *   - Vertices removed from the game are RED (error).
 *   - The final winning region is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Both players have memoryless optimal strategies.
 *   - Max always wins on a strongly connected graph that contains a vertex of F.
 *   - Adding edges can only enlarge Max's winning region.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

interface Task {
    graph?: Adjacency;
    max?: string[];
    accepting?: string[];
}

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["D"],
    D: ["C", "E"],
    E: ["F"],
    F: ["E"],
    G: ["H"],
    H: ["G"],
};

const DEFAULT_MAX = ["A", "C", "E"];
const DEFAULT_ACCEPTING = ["C", "F"];
const MAX_VERTICES = 18;
const MAX_FRAMES = 700;

function normalize(input: unknown): {
    adjacency: Adjacency;
    max: Set<string>;
    accepting: Set<string>;
} {
    const task = (input as Task | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [];
    for (const [u, targets] of Object.entries(source)) {
        if (!adjacency[u]) continue;
        for (const v of targets) if (adjacency[v] && v !== u) adjacency[u].push(v);
        adjacency[u].sort();
    }
    const maxList = Array.isArray(task.max) ? task.max : DEFAULT_MAX;
    const acceptList = Array.isArray(task.accepting) ? task.accepting : DEFAULT_ACCEPTING;
    return {
        adjacency,
        max: new Set(maxList.filter((v) => adjacency[v] !== undefined)),
        accepting: new Set(acceptList.filter((v) => adjacency[v] !== undefined)),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { adjacency, max, accepting } = normalize(input);
    const vertices = Object.keys(adjacency);
    const nodes = makeGraphNodes(vertices);
    const baseEdges = makeGraphEdges(adjacency);
    const n = vertices.length;
    let step = 0;
    let round = 0;
    let removed = new Set<string>();
    let active = new Set<string>();
    let latest: string[] = [];

    const snap = (
        description: string,
        codeLineNumber: number,
        options: { winning?: Set<string>; meta?: Record<string, MetaValue> } = {},
    ): VisualFrame => {
        const stateOf = (label: string): EntityState => {
            if (removed.has(label)) return "error";
            if (latest.includes(label)) return "comparing";
            if (active.has(label)) return "visited";
            if (options.winning?.has(label)) return "sorted";
            if (accepting.has(label)) return "highlight";
            return "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                metadata: { ...node.metadata, owner: max.has(node.label) ? "max" : "min" },
                state: stateOf(node.label),
            })),
            edges: baseEdges.map((edge) => {
                const u = String(edge.sourceId).replace("node-", "");
                const v = String(edge.targetId).replace("node-", "");
                const state: EntityState =
                    active.has(u) && active.has(v)
                        ? "active"
                        : removed.has(u) || removed.has(v)
                          ? "unvisited"
                          : "idle";
                return { ...edge, state };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                round,
                maxAttractor: [...active].sort(),
                removed: [...removed].sort(),
                ...options.meta,
            },
        };
    };

    const attractor = (
        player: "max" | "min",
        target: Set<string>,
        universe: Set<string>,
    ): Set<string> => {
        const inAttr = new Set([...target].filter((v) => universe.has(v)));
        active = new Set(inAttr);
        latest = [...inAttr].sort();
        const holder = player === "max" ? "max" : "min";
        let changed = true;
        while (changed) {
            changed = false;
            const wave: string[] = [];
            for (const v of [...universe].sort()) {
                if (inAttr.has(v)) continue;
                const successors = (adjacency[v] ?? []).filter((w) => universe.has(w));
                if (successors.length === 0) continue;
                const owned = holder === "max" ? max.has(v) : !max.has(v);
                const enters = owned
                    ? successors.some((w) => inAttr.has(w))
                    : successors.every((w) => inAttr.has(w));
                if (enters) {
                    inAttr.add(v);
                    wave.push(v);
                }
            }
            if (wave.length > 0) {
                for (const v of wave) active.add(v);
                latest = wave;
                changed = true;
            }
        }

        return inAttr;
    };

    yield snap(
        `Start: Max owns [${[...max].sort().join(", ")}] and accepts [${[...accepting].sort().join(", ")}].`,
        0,
        { meta: { winning: vertices } },
    );

    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exact attractor loop is capped at ${MAX_VERTICES}.`,
            7,
            {
                meta: { winning: [] },
            },
        );
        return;
    }

    let remaining = new Set(vertices);
    let winning = new Set<string>();
    let done = false;

    while (!done && step < MAX_FRAMES) {
        round += 1;
        yield snap(`Round ${round}: keep only the remaining ${remaining.size} vertices.`, 6, {
            meta: { remaining: [...remaining].sort() },
        });

        const target = new Set([...accepting].filter((v) => remaining.has(v)));
        yield snap(
            `Compute the Max attractor of the accepting set [${[...target].sort().join(", ")}].`,
            1,
            {},
        );
        const maxAttr = attractor("max", target, remaining);

        yield snap(
            `Max attractor now holds [${[...maxAttr].sort().join(", ")}]; rule: Max needs one successor, Min needs all.`,
            2,
            { meta: { attractorSize: maxAttr.size } },
        );

        if (maxAttr.size === remaining.size) {
            winning = remaining;
            yield snap(`The Max attractor covers the remaining game, so Max wins all of it.`, 3, {
                winning,
                meta: { covered: true },
            });
            done = true;
            break;
        }

        const outside = new Set([...remaining].filter((v) => !maxAttr.has(v)));
        yield snap(
            `Min can stay outside the attractor; compute her attractor of [${[...outside].sort().join(", ")}].`,
            4,
            {
                meta: { outside: [...outside].sort() },
            },
        );
        const minAttr = attractor("min", outside, remaining);

        const nextRemaining = new Set([...remaining].filter((v) => !minAttr.has(v)));
        removed = new Set([...removed, ...minAttr]);
        yield snap(
            `Remove Min's attractor [${[...minAttr].sort().join(", ")}]; ${nextRemaining.size} vertices stay.`,
            5,
            { meta: { removedNow: [...minAttr].sort() } },
        );
        remaining = nextRemaining;
        if (remaining.size === 0) {
            done = true;
        }
    }

    winning = remaining;
    active = new Set();
    latest = [];
    yield snap(`Done: Max's winning region is [${[...winning].sort().join(", ")}].`, 7, {
        winning,
        meta: { winning: [...winning].sort() },
    });
}

const module: AlgorithmModule = {
    id: "buchi-game",
    name: "Büchi Game",
    category: "graph",
    complexity: { time: "O(V · (V + E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH, max: DEFAULT_MAX, accepting: DEFAULT_ACCEPTING },
    visualType: "graph",
    run,
    pseudocode: [
        "start with every vertex still in the game",
        "compute the Max attractor of the accepting vertices",
        "a Max vertex joins if one successor joins; a Min vertex joins if all do",
        "if the attractor covers the remaining game, Max wins all of it",
        "otherwise compute the Min attractor of the rest",
        "remove every vertex Min can trap outside the Max attractor",
        "repeat on the smaller game",
        "done: the remaining vertices are Max's winning region",
    ],
    education: {
        intuition:
            "Max wins by reaching the accepting set again and again. The set of vertices from which she can force one visit is an attractor, and it is computed outward from the accepting vertices. If that attractor covers everything, she can repeat the visit forever. If not, Min can keep the token in the uncovered part, so those vertices are removed by a Min attractor and the argument restarts on what is left.",
        invariants: [
            "The Max attractor contains every vertex from which Max can force a visit to the accepting set.",
            "A Max vertex enters when one successor enters; a Min vertex enters when all successors enter.",
            "Removed vertices are winning for Min in the original game.",
            "The remaining set shrinks strictly between rounds unless the attractor covers it.",
        ],
        correctness:
            "If the Max attractor covers the remaining game, Max has a memoryless strategy that returns to the accepting set after every visit, so she wins. If it does not, Min's attractor of the complement is a trap outside the Max attractor: inside it Min can avoid the accepting set forever, so it is losing for Max and can be deleted. Deleting losing vertices preserves the winning region of the rest. The loop repeats, and each round either terminates or removes at least one vertex, so it ends with exactly the winning region.",
        complexityRationale:
            "An attractor computation visits each vertex and edge a constant number of times, so it costs O(V + E). Each round removes at least one vertex, giving at most V rounds and O(V (V + E)) time. The adjacency, attractor sets, and frame state use O(V + E) space.",
        uses: [
            "Liveness verification of reactive systems",
            "Winning-region analysis in repeated reachability games",
            "A building block for Rabin, Streett, and parity game solvers",
        ],
        references: [
            "Thomas, Automata on infinite objects (1990)",
            "Zielonka, Infinite games on finitely coloured graphs (1998)",
            "Chatterjee, Henzinger, and Piterman, Büchi games (2010)",
        ],
        workedExample:
            "With accepting vertices C and F and Max owning A, C, E, the Max attractor grows from C and F: A can move to C, E can move to F, then D is Min-owned and both of its successors C and E are in the attractor, then B follows. If a Min-controlled pair G <-> H has no path into this attractor, Min's attractor removes it, and the next round covers the rest.",
    },
};

export default module;
