/**
 * glauber-ising-dynamics.ts - Glauber Dynamics for the Ising Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each vertex carries an up (+1) or down (-1) spin. The Ising energy of a
 * configuration is E = -sum over edges of s(u) * s(v) - h * sum of s(v), so
 * aligned neighbors and a positive field lower the energy. One Glauber step
 * picks a vertex, computes its local field H from its neighbors plus the
 * external field, and sets the spin to +1 with probability
 * 1 / (1 + exp(-2 H / T)). At temperature T the chain samples configurations
 * with probability proportional to exp(-E / T).
 *
 * The exact Ising partition function enumerates every configuration; this
 * module instead follows one stochastic trajectory of the heat-bath chain,
 * which is the standard way to visualize how spins relax toward order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * (V + E)) to recompute energy after each flip
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Up spins are BLUE (visited); down spins are ORANGE (unvisited).
 *   - The vertex being updated is YELLOW (comparing); its neighbors are
 *     HIGHLIGHTED.
 *   - The final configuration turns every vertex GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The energy changes only through the flipped vertex and its edges.
 *   - Magnetization is the sum of the spins and moves by exactly two on a flip.
 *   - At zero temperature a spin always aligns with the sign of its local field.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface IsingInput {
    graph?: Record<string, string[]>;
    spins?: Record<string, number>;
    seed?: number;
    steps?: number;
    temperature?: number;
    field?: number;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D", "E"],
    D: ["B", "C"],
    E: ["C"],
};

const DEFAULT_SPINS: Record<string, number> = {
    A: 1,
    B: 1,
    C: -1,
    D: -1,
    E: 1,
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as IsingInput | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const initial = task.spins ?? DEFAULT_SPINS;
    const seed = task.seed ?? 20261213;
    const steps = Math.max(0, Math.min(60, task.steps ?? 10));
    const temperature = Math.max(0, task.temperature ?? 1.5);
    const field = task.field ?? 0;
    const random = mulberry32(seed);

    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const safeLabels = labels;
    const neighborSets = new Map<string, Set<string>>(
        safeLabels.map((label) => [label, new Set()]),
    );
    const pairKeys = new Set<string>();
    const edgePairs: Array<[string, string]> = [];
    for (const [u, raw] of Object.entries(adjacency)) {
        if (!neighborSets.has(u)) continue;
        for (const v of raw) {
            if (!neighborSets.has(v) || u === v) continue;
            neighborSets.get(u)?.add(v);
            neighborSets.get(v)?.add(u);
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (!pairKeys.has(key)) {
                pairKeys.add(key);
                edgePairs.push(u < v ? [u, v] : [v, u]);
            }
        }
    }
    const neighbors = new Map<string, string[]>(
        [...neighborSets].map(([label, set]) => [label, [...set].sort()]),
    );
    edgePairs.sort((a, b) => `${a[0]}${a[1]}`.localeCompare(`${b[0]}${b[1]}`));

    const spins = new Map<string, number>();
    for (const label of safeLabels) {
        spins.set(label, (initial[label] ?? 0) >= 0 ? 1 : -1);
    }

    const nodes = makeGraphNodes(safeLabels);
    const edges: VisualEdge[] = edgePairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const energy = (): number => {
        let value = 0;
        for (const [u, v] of edgePairs) {
            value -= (spins.get(u) ?? 0) * (spins.get(v) ?? 0);
        }
        for (const label of safeLabels) value -= field * (spins.get(label) ?? 0);
        return value;
    };
    const magnetization = (): number =>
        safeLabels.reduce((sum, label) => sum + (spins.get(label) ?? 0), 0);

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: string | null,
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => {
            let state: EntityState;
            if (final) state = "sorted";
            else if (node.label === active) state = "comparing";
            else if (active !== null && (neighbors.get(active) ?? []).includes(node.label))
                state = "highlight";
            else state = (spins.get(node.label) ?? 1) > 0 ? "visited" : "unvisited";
            return { ...node, state };
        }),
        edges: edges.map((edge) => {
            const u = edge.sourceId.replace(/^node-/, "");
            const v = edge.targetId.replace(/^node-/, "");
            const same = (spins.get(u) ?? 0) === (spins.get(v) ?? 0);
            return { ...edge, state: same ? ("path" as const) : ("idle" as const) };
        }),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            spins: safeLabels.map((label) => `${label}:${spins.get(label) ?? 0}`),
            energy: energy(),
            magnetization: magnetization(),
            temperature,
            field,
            ...extra,
        },
    });

    yield snap(
        `Read the graph, ${safeLabels.length} spins, seed ${seed}, and temperature ${temperature}.`,
        0,
        null,
        { seed, steps },
    );
    yield snap(`Initial energy ${energy().toFixed(3)}, magnetization ${magnetization()}.`, 1, null);

    if (steps > 0 && safeLabels.length > 0) {
        yield snap(`Run ${steps} Glauber updates at temperature ${temperature}.`, 2, null);
    }

    for (let index = 0; index < steps && safeLabels.length > 0; index += 1) {
        const vertex = safeLabels[Math.floor(random() * safeLabels.length)] ?? safeLabels[0] ?? "A";
        const localField =
            (neighbors.get(vertex) ?? []).reduce((sum, nb) => sum + (spins.get(nb) ?? 0), 0) +
            field;
        yield snap(
            `Step ${index + 1}: pick ${vertex}; local field ${localField.toFixed(3)}.`,
            3,
            vertex,
            { step: index + 1, vertex, localField },
        );

        const flipProbability =
            temperature <= 0
                ? localField > 0
                    ? 1
                    : localField < 0
                      ? 0
                      : 0.5
                : 1 / (1 + Math.exp((-2 * localField) / temperature));
        const draw = random();
        const before = spins.get(vertex) ?? 1;
        const after = draw < flipProbability ? 1 : -1;
        spins.set(vertex, after);
        yield snap(
            `Draw ${draw.toFixed(4)} against ${flipProbability.toFixed(4)}: ${vertex} becomes ${after > 0 ? "up" : "down"}.`,
            4,
            vertex,
            {
                step: index + 1,
                vertex,
                localField,
                before,
                after,
                flipProbability,
                draw,
                flipped: before !== after,
            },
        );

        yield snap(`Energy ${energy().toFixed(3)}, magnetization ${magnetization()}.`, 5, vertex, {
            step: index + 1,
        });
    }

    yield snap(
        `Final configuration: energy ${energy().toFixed(3)}, magnetization ${magnetization()}.`,
        6,
        null,
        {},
        true,
    );
}

const module: AlgorithmModule = {
    id: "glauber-ising-dynamics",
    name: "Glauber Dynamics (Ising Model)",
    category: "graph",
    complexity: { time: "O(steps * (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: DEFAULT_GRAPH,
        spins: DEFAULT_SPINS,
        seed: 20261213,
        steps: 10,
        temperature: 1.5,
        field: 0,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph, initial spins, seed, and temperature",
        "compute the initial energy and magnetization",
        "repeat for the chosen number of steps:",
        "  pick a vertex and compute its local field",
        "  set it to up with probability 1 / (1 + exp(-2H/T))",
        "  update the energy and magnetization",
        "return the final spin configuration",
    ],
    education: {
        intuition:
            "A spin looks at its neighbors and at the external field. If the surrounding spins and the field push it up, it is likely to point up; the temperature controls how often it does the opposite. Repeating the update lets a random configuration relax toward the low-energy states that dominate the Ising distribution.",
        invariants: [
            "Exactly one spin may change per Glauber step.",
            "The magnetization changes by exactly two when a spin flips and by zero otherwise.",
            "The flip probability is always between zero and one inclusive.",
        ],
        correctness:
            "The local field is the change in energy (up to sign) caused by flipping the chosen spin, so the heat-bath probability 1 / (1 + exp(-2H/T)) is exactly the conditional Boltzmann weight of setting it up. Drawing independently for the chosen vertex therefore realizes one transition of the Glauber chain, whose stationary distribution is the Ising measure. The reported energy and magnetization are recomputed from the actual spin map, so every frame describes the true state.",
        complexityRationale:
            "A step scans the neighbors of one vertex to form the local field and then rescans all edges to report the energy, which is O(V + E); over s steps this is O(s * (V + E)). The spin map and the deduplicated edge list use O(V + E) space.",
        uses: [
            "Sampling from Ising and lattice-field models in statistical physics",
            "Image denoising with a pairwise Markov random field",
            "A heat-bath building block in Markov chain Monte Carlo",
        ],
        references: [
            "R. J. Glauber, Time-Dependent Statistics of the Ising Model, Journal of Mathematical Physics, 1963",
            "D. A. Levin, Y. Peres, and E. L. Wilmer, Markov Chains and Mixing Times, American Mathematical Society, 2009",
        ],
        workedExample:
            "Suppose vertex C is down, its two neighbors are up, and the field is zero. The local field is +2, so at temperature 1.5 the chance of setting C up is 1 / (1 + exp(-4 / 1.5)), about 0.93. If the draw is 0.40, C flips up, the energy drops by four (two aligned edges become favorable), and the magnetization rises by two.",
    },
};

export default module;
