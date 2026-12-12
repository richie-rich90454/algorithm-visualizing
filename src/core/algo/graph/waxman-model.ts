/**
 * waxman-model.ts – The Waxman Random Geometric Graph Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Waxman model places n vertices uniformly in the unit square and joins
 * each pair {u, v} independently with probability
 *
 *     p(u, v) = β · exp(−dist(u, v) / (α · L)),
 *
 * where L is the largest pairwise distance and α, β are in (0, 1]. Short edges
 * are therefore likely and long edges are rare, with α controlling how fast
 * the probability decays and β the overall density. Unlike the fixed-radius
 * random geometric graph, the edge rule is probabilistic rather than a hard
 * distance threshold.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) – one trial per pair
 *   Space: O(n^2) for the dense model, O(n + E) for the output graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Placed vertices are BLUE (visited).
 *   - The two endpoints of the pair under test are YELLOW (comparing).
 *   - An accepted edge is drawn as the PATH; rejected pairs never appear.
 *   - The final graph turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - p decreases monotonically with distance.
 *   - β = 0 always gives the empty graph and β = 1 gives the densest sample.
 *   - The expected number of edges is Σ p over all pairs.
 */

import type {
    AlgorithmModule,
    MetaValue,
    VisualEdge,
    VisualFrame,
} from "@/types";
import { makeGraphNodes } from "./graph-util";

interface WaxmanInput {
    n?: number;
    alpha?: number;
    beta?: number;
    seed?: number;
}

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

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function distance(a: [number, number], b: [number, number]): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/**
 * The Waxman model generator.
 *
 * @param input `{ n, alpha, beta, seed }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as WaxmanInput | null) ?? {};
    const n = clamp(Math.floor(task.n ?? 7), 2, 10);
    const alpha = clamp(task.alpha ?? 0.5, 0.01, 1);
    const beta = clamp(task.beta ?? 0.6, 0, 1);
    const seed = task.seed ?? 20261212;
    const random = mulberry32(seed);

    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const points = new Map<string, [number, number]>();
    for (const label of labels) {
        points.set(label, [random(), random()]);
    }
    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            pairs.push([labels[i] ?? "", labels[j] ?? ""]);
        }
    }
    let longest = 0;
    for (const [u, v] of pairs) {
        longest = Math.max(longest, distance(points.get(u) ?? [0, 0], points.get(v) ?? [0, 0]));
    }
    const scale = longest > 0 ? longest : 1;

    const nodes = makeGraphNodes(labels);
    const accepted: Array<[string, string]> = [];
    let step = 0;

    const edgesNow = (candidate: [string, string] | null, acceptedCandidate: boolean): VisualEdge[] => {
        const list: VisualEdge[] = accepted.map(([u, v]) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: "path",
            directed: false,
        }));
        if (candidate) {
            const [u, v] = candidate;
            list.push({
                id: `edge-${u}-${v}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: "",
                state: acceptedCandidate ? "path" : "comparing",
                directed: false,
            });
        }
        return list;
    };

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        candidate: [string, string] | null = null,
        acceptedCandidate = false,
        final = false,
    ): VisualFrame => {
        const active = new Set(candidate ?? []);
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                x: (points.get(node.label)?.[0] ?? 0) * 100,
                y: (points.get(node.label)?.[1] ?? 0) * 100,
                state: final
                    ? "sorted"
                    : active.has(node.label)
                      ? "comparing"
                      : "visited",
            })),
            edges: edgesNow(candidate, acceptedCandidate),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                n,
                alpha,
                beta,
                seed,
                points: labels.map((label) => {
                    const point = points.get(label) ?? [0, 0];
                    return `${label}:(${point[0].toFixed(3)},${point[1].toFixed(3)})`;
                }),
                edgeCount: accepted.length,
                ...extra,
            },
        };
    };

    yield snap("Read n, α, β and the seed.", 0, {}, null, false);
    yield snap("Place the vertices uniformly in the unit square.", 0, {}, null, false);
    yield snap(`The largest pairwise distance is L = ${scale.toFixed(3)}.`, 1, {
        longest: scale,
    });

    for (const [u, v] of pairs) {
        yield snap(`Consider the pair ${u}-${v}.`, 2, { pair: `${u}-${v}` }, [u, v], false);
        const d = distance(points.get(u) ?? [0, 0], points.get(v) ?? [0, 0]);
        const probability = beta * Math.exp(-d / (alpha * scale));
        yield snap(
            `distance ${d.toFixed(3)} gives p = ${probability.toFixed(3)}.`,
            3,
            { pair: `${u}-${v}`, distance: d, probability },
            [u, v],
            false,
        );
        const draw = random();
        const keep = draw < probability;
        if (keep) {
            accepted.push([u, v]);
        }
        yield snap(
            keep
                ? `Draw ${draw.toFixed(3)} < ${probability.toFixed(3)}: keep ${u}-${v}.`
                : `Draw ${draw.toFixed(3)} ≥ ${probability.toFixed(3)}: reject ${u}-${v}.`,
            4,
            { pair: `${u}-${v}`, draw, probability, kept: keep },
            keep ? null : [u, v],
            keep,
        );
    }

    yield snap(`Done – ${accepted.length} edge(s) in the Waxman sample.`, 5, {}, null, false, true);
}

/** The Waxman model module, registered with the engine. */
const module: AlgorithmModule = {
    id: "waxman-model",
    name: "Waxman Model",
    category: "graph",
    complexity: { time: "O(n^2)", space: "O(n + E)" },
    defaultInput: { n: 7, alpha: 0.5, beta: 0.6, seed: 20261212 },
    visualType: "graph",
    run,
    pseudocode: [
        "place n vertices uniformly at random in the unit square",
        "L ← the largest pairwise distance",
        "for every unordered pair {u, v}:",
        "  p ← β · exp(−dist(u, v) / (α · L))",
        "  add edge {u, v} with probability p",
        "return the sampled graph",
    ],
    education: {
        intuition:
            "Put points in a square and connect nearby pairs more often than distant ones. The exponential rule makes the model a soft version of a geometric graph: there is no hard cutoff, but the chance of an edge fades smoothly with distance. It is a standard toy model for wireless and road-like networks.",
        invariants: [
            "Every pair is tested exactly once and independently.",
            "The probability is always in [0, 1] and decreases as distance grows.",
            "The accepted edges are exactly the pairs whose random draw fell below p.",
        ],
        correctness:
            "The loop visits every unordered pair, computes the Waxman probability from the actual coordinates, draws one uniform number, and keeps the edge exactly when the draw is below the probability. That is the definition of independent Bernoulli sampling with the Waxman probabilities, so the emitted graph is a correct sample for the given seed.",
        complexityRationale:
            "There are n(n−1)/2 pairs, each costing constant time, so the sampling is O(n^2). Storing all points is O(n), and the accepted edge list is O(E); a dense output can be O(n^2).",
        uses: [
            "Modeling wireless ad hoc networks",
            "Generating geometric test graphs",
            "Studying percolation and connectivity thresholds",
            "Comparing random graph models",
        ],
        references: [
            'B. M. Waxman, "Routing of multipoint connections", IEEE Journal on Selected Areas in Communications, 1988',
            "M. Penrose, Random Geometric Graphs, Oxford University Press, 2003",
            "D. Easley and J. Kleinberg, Networks, Crowds, and Markets, Cambridge University Press, 2010",
        ],
        workedExample:
            "With three points at distances 0.2, 0.5 and 0.9, L = 0.9. For α = 0.5 and β = 0.6, the pair at distance 0.2 has p = 0.6·exp(−0.2/0.45) ≈ 0.384, while the pair at 0.9 has p = 0.6·exp(−2) ≈ 0.081. Short pairs are roughly five times more likely to be joined.",
    },
};

export default module;
