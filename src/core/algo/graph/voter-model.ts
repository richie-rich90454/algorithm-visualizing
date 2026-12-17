/**
 * voter-model.ts – The Voter Model on a Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each vertex carries an opinion. At every step one undirected edge and one
 * direction along it are chosen uniformly at random, and the target vertex
 * copies the source vertex's opinion. Opinions therefore spread by contact,
 * the number of vertices holding each opinion performs a martingale, and the
 * process eventually freezes in consensus.
 *
 * This is the classic voter model of population genetics and opinion dynamics.
 * It differs from averaging models (DeGroot), pairwise-conformity rules
 * (Sznajd) and cultural-feature models (Axelrod): here a vertex simply adopts
 * one neighbor's entire opinion, chosen at random.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps · (V + E)) for recounting after each copy
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Opinion 0 vertices are BLUE (visited); opinion 1 vertices are ORANGE
 *     (unvisited).
 *   - The copying source is YELLOW (comparing) and the target is HIGHLIGHTED.
 *   - The chosen edge is drawn as the PATH.
 *   - The final consensus graph turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The count of each opinion changes by at most one per step.
 *   - Consensus is absorbing: once all opinions agree, nothing changes.
 *   - On any connected graph the process reaches consensus with probability 1.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface VoterInput {
    graph?: Record<string, string[]>;
    opinions?: Record<string, number>;
    seed?: number;
    maxSteps?: number;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "D", "E"],
    D: ["B", "C", "F"],
    E: ["C", "F"],
    F: ["D", "E"],
};

const DEFAULT_OPINIONS: Record<string, number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 1,
    E: 1,
    F: 1,
};

/** Small, fast, deterministic 32-bit PRNG (mulberry32). */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * The voter model generator.
 *
 * @param input `{ graph, opinions, seed, maxSteps }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as VoterInput | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const initial = task.opinions ?? DEFAULT_OPINIONS;
    const seed = task.seed ?? 20261212;
    const maxSteps = Math.max(1, Math.min(200, task.maxSteps ?? 30));
    const random = mulberry32(seed);

    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const opinions = new Map<string, number>();
    for (const label of labels) {
        opinions.set(label, initial[label] ?? 0);
    }

    const pairs = new Map<string, [string, string]>();
    for (const [u, raw] of Object.entries(adjacency)) {
        for (const v of raw) {
            if (u === v || !labels.includes(u) || !labels.includes(v)) {
                continue;
            }
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (!pairs.has(key)) {
                pairs.set(key, u < v ? [u, v] : [v, u]);
            }
        }
    }
    const edgeList = [...pairs.values()].sort((a, b) =>
        `${a[0]}${a[1]}`.localeCompare(`${b[0]}${b[1]}`),
    );

    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges: VisualEdge[] = edgeList.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const counts = (): number[] => {
        const byOpinion = new Map<number, number>();
        for (const value of opinions.values()) {
            byOpinion.set(value, (byOpinion.get(value) ?? 0) + 1);
        }
        return [...byOpinion.entries()].sort((a, b) => a[0] - b[0]).map(([, count]) => count);
    };
    const consensus = (): boolean => new Set(opinions.values()).size <= 1;

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: { from?: string; to?: string } = {},
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => {
        const agreed = consensus();
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                state: final
                    ? "sorted"
                    : node.label === active.from
                      ? "comparing"
                      : node.label === active.to
                        ? "highlight"
                        : (opinions.get(node.label) ?? 0) === 0
                          ? "visited"
                          : "unvisited",
            })),
            edges: edges.map((edge) => {
                const key = `${edge.sourceId.replace(/^node-/, "")}|${edge.targetId.replace(/^node-/, "")}`;
                const chosen =
                    active.from !== undefined &&
                    active.to !== undefined &&
                    (key === `${active.from}|${active.to}` ||
                        key === `${active.to}|${active.from}`);
                return { ...edge, state: chosen ? ("path" as const) : ("idle" as const) };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                opinions: labels.map((label) => `${label}:${opinions.get(label) ?? 0}`),
                counts: counts(),
                consensus: agreed,
                ...extra,
            },
        };
    };

    yield snap("Read the graph, the initial opinions, and the seed.", 0);
    yield snap("Count how many vertices hold each opinion.", 1, {}, { counts: counts() });

    let executed = 0;
    if (!consensus() && edgeList.length > 0) {
        yield snap(`Repeat while more than one opinion survives (limit ${maxSteps}).`, 2);
    }
    while (!consensus() && executed < maxSteps && edgeList.length > 0) {
        const edgeIndex = Math.floor(random() * edgeList.length);
        const [u, v] = edgeList[edgeIndex] ?? ["", ""];
        const flip = random() < 0.5;
        const from = flip ? v : u;
        const to = flip ? u : v;
        yield snap(
            `Pick edge ${u}-${v} and copy ${from} into ${to}.`,
            3,
            { from, to },
            {
                edge: `${u}-${v}`,
                from,
                to,
                step: executed,
            },
        );

        opinions.set(to, opinions.get(from) ?? 0);
        yield snap(
            `${to} adopts opinion ${opinions.get(to)} from ${from}.`,
            4,
            { from, to },
            {
                from,
                to,
                opinion: opinions.get(to) ?? 0,
                step: executed,
            },
        );

        executed += 1;
        yield snap(
            `Recount: ${counts().join(" / ")}.`,
            5,
            { from, to },
            {
                counts: counts(),
                step: executed,
            },
        );
    }

    yield snap(
        consensus()
            ? `Consensus reached after ${executed} step(s).`
            : `Step limit reached with ${new Set(opinions.values()).size} opinion(s) alive.`,
        6,
        {},
        { steps: executed, consensus: consensus() },
        true,
    );
}

/** The voter model module, registered with the engine. */
const module: AlgorithmModule = {
    id: "voter-model",
    name: "Voter Model",
    category: "graph",
    complexity: { time: "O(steps · (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: DEFAULT_GRAPH,
        opinions: DEFAULT_OPINIONS,
        seed: 20261212,
        maxSteps: 30,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph, initial opinions, and seed",
        "count vertices holding each opinion",
        "repeat until one opinion remains or a step limit is reached:",
        "  pick a random edge and a random direction",
        "  copy the source opinion to the target vertex",
        "  recount the opinions",
        "return the final opinions and consensus flag",
    ],
    education: {
        intuition:
            "People copy their neighbors. Every step picks one contact and one direction, and the listener adopts the speaker's opinion wholesale. Because the total number of each opinion changes by at most one, the process wanders until one opinion takes over, and the probability that a given opinion wins is its initial share.",
        invariants: [
            "The sum of the opinion counts is always the number of vertices.",
            "Exactly one vertex changes per step, and only to a neighbor's value.",
            "Consensus is absorbing: once reached, no further frame changes an opinion.",
        ],
        correctness:
            "Each step chooses an edge and a direction uniformly, then performs the only update of the model, so the simulation follows the voter process exactly for the given PRNG stream. The consensus predicate is checked before every step and after each copy, so the loop stops exactly at absorption or at the step limit. The final frame reports the true opinion counts and consensus flag.",
        complexityRationale:
            "One copy is constant work, but recounting the opinions scans all vertices, and building the edge list is linear in the input. Over t steps this is O(t · (V + E)). The opinion map, count map and edge list each use O(V + E) space.",
        uses: [
            "Modeling language and cultural drift",
            "Population genetics under neutral drift",
            "Studying consensus times in social networks",
            "Baseline for opinion-dynamics comparisons",
        ],
        references: [
            'P. Clifford and A. Sudbury, "A model for spatial conflict", Biometrika, 1973',
            'R. Holley and T. Liggett, "Ergodic theorems for weakly interacting systems", Annals of Probability, 1975',
            "D. Easley and J. Kleinberg, Networks, Crowds, and Markets, Cambridge University Press, 2010",
        ],
        workedExample:
            "On a triangle with opinions A=0, B=0, C=1, suppose the first step picks edge B-C and copies C into B. The opinions become 0, 1, 1. A later step could copy A into C, returning to two opinions. Consensus arrives only when every vertex has the same value.",
    },
};

export default module;
