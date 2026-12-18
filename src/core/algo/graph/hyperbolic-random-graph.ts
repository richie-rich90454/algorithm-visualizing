/**
 * hyperbolic-random-graph.ts – Hyperbolic Random Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The hyperbolic random graph places n points uniformly at random inside a
 * hyperbolic disk of radius R and joins two points whenever their hyperbolic
 * distance is at most R. Space expands exponentially in hyperbolic geometry,
 * so most of the disk's area sits near its rim: a uniform sample therefore
 * has many peripheral points and a few central ones. Connecting nearby points
 * then produces a graph with strong clustering and a heterogeneous degree
 * distribution, properties that Euclidean random geometric graphs lack.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) to score every pair
 *   Space: O(n + E) for the points and sampled edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are sampled one at a time (BLUE, visited).
 *   - The pair under test is GOLD (comparing); accepted edges are BLUE.
 *   - Meta carries the radii and angles so each edge can be rechecked.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every point lies within hyperbolic radius R of the origin.
 *   - Hyperbolic distance is symmetric and satisfies the triangle inequality.
 *   - An edge is present exactly when the distance between its endpoints is
 *     at most R.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

/** Deterministic 32-bit PRNG shared with the other randomized graph modules. */
function mulberry32(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Hyperbolic distance between two points given in polar coordinates. */
function hyperbolicDistance(r1: number, a1: number, r2: number, a2: number): number {
    const cosh = Math.cosh(r1) * Math.cosh(r2) - Math.sinh(r1) * Math.sinh(r2) * Math.cos(a1 - a2);
    return Math.acosh(Math.max(1, cosh));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { nodes?: number; radius?: number; seed?: number } | null) ?? {};
    const n = Math.max(3, Math.min(16, Math.floor(task.nodes ?? 8)));
    const R = Math.max(0.5, Math.min(5, Number(task.radius ?? 2.2)));
    const seed = Math.floor(task.seed ?? 11);
    const rand = mulberry32(seed);
    const labels = Array.from({ length: n }, (_, i) => `v${i}`);
    const nodes = makeGraphNodes(labels);
    const radii: number[] = [];
    const angles: number[] = [];
    const edges: VisualEdge[] = [];
    const degree = new Map<string, number>(labels.map((l) => [l, 0]));
    let step = 0;

    const paint = (pair: [string, string] | null): void => {
        for (const node of nodes) {
            const index = Number(node.label.slice(1));
            const isPair = pair !== null && (node.label === pair[0] || node.label === pair[1]);
            node.state = (
                isPair
                    ? "comparing"
                    : index < radii.length
                      ? (degree.get(node.label) ?? 0) > 0
                          ? "path"
                          : "visited"
                      : "unvisited"
            ) as EntityState;
        }
        for (const e of edges) e.state = "path";
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            labels: labels.join(","),
            radii: [...radii],
            angles: [...angles],
            edgeCount: edges.length,
            nodes: n,
            radius: R,
            seed,
            ...meta,
        },
    });

    yield snap(
        `Hyperbolic random graph: ${n} points in a disk of radius ${R.toFixed(2)}, seed ${seed}.`,
        0,
    );

    for (let i = 0; i < n; i++) {
        const u = rand();
        const r = Math.acosh(1 + u * (Math.cosh(R) - 1));
        const theta = 2 * Math.PI * rand();
        radii.push(r);
        angles.push(theta);
        paint(null);
        yield snap(
            `Sample ${labels[i]}: angle ${theta.toFixed(3)}, radius ${r.toFixed(3)} (at most ${R.toFixed(2)}).`,
            1,
            { point: labels[i] },
        );
    }

    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
            const d = hyperbolicDistance(radii[i], angles[i], radii[j], angles[j]);
            paint([labels[i], labels[j]]);
            yield snap(
                `Distance ${labels[i]}–${labels[j]} is ${d.toFixed(4)} in hyperbolic geometry.`,
                2,
                { u: labels[i], v: labels[j], distance: d },
            );
            const accepted = d <= R;
            if (accepted) {
                edges.push({
                    id: `edge-${labels[i]}-${labels[j]}`,
                    sourceId: `node-${labels[i]}`,
                    targetId: `node-${labels[j]}`,
                    label: "",
                    state: "path",
                    directed: false,
                });
                degree.set(labels[i], (degree.get(labels[i]) ?? 0) + 1);
                degree.set(labels[j], (degree.get(labels[j]) ?? 0) + 1);
            }
            yield snap(
                accepted
                    ? `${d.toFixed(4)} ≤ ${R.toFixed(2)}: connect ${labels[i]}–${labels[j]}.`
                    : `${d.toFixed(4)} > ${R.toFixed(2)}: leave ${labels[i]}–${labels[j]} unconnected.`,
                3,
                { u: labels[i], v: labels[j], distance: d, accepted },
            );
        }
    }

    for (const node of nodes) node.state = "sorted";
    const averageDegree = n === 0 ? 0 : (2 * edges.length) / n;
    yield snap(
        `Done: ${edges.length} edge(s) among ${n} points, average degree ${averageDegree.toFixed(3)}.`,
        4,
        { averageDegree, final: true },
    );
}

const module: AlgorithmModule = {
    id: "hyperbolic-random-graph",
    name: "Hyperbolic Random Graph",
    category: "graph",
    complexity: { time: "O(n^2)", space: "O(n + E)" },
    defaultInput: { nodes: 8, radius: 2.2, seed: 11 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the number of points n, the disk radius R, and the seed",
        "sample each point: angle uniform, radius from the hyperbolic area law",
        "compute the hyperbolic distance between each pair",
        "add an edge whenever the distance is at most R",
        "done: report the graph and its average degree",
    ],
    education: {
        intuition:
            "Hyperbolic space is roomy: a disk of radius R has area growing like e^R, so almost all of it lies near the boundary. Sampling uniformly therefore sprinkles many points near the rim and few near the center, and connecting only close pairs yields a hub-and-spoke structure with tight triangles. This is why hyperbolic geometry is a popular explanation for the shape of real networks.",
        invariants: [
            "Every sampled radius lies between 0 and R.",
            "Distances are symmetric and nonnegative.",
            "An edge exists exactly when its endpoint distance is at most R.",
        ],
        correctness:
            "The radial coordinate is drawn by inverting the cumulative area of a hyperbolic disk, whose area element is proportional to sinh(r), so cosh(r) is uniform on [1, cosh(R)] and r = arcosh(1 + u(cosh R - 1)). The distance formula comes from the hyperbolic law of cosines. Testing every unordered pair against R and keeping the successes realizes the model's edge rule exactly, with no probabilistic approximation.",
        complexityRationale:
            "Sampling n points costs O(n). There are n(n - 1)/2 pairs, and each distance is a constant number of transcendental operations, so the total is O(n^2). Storing the points, labels, and accepted edges takes O(n + E).",
        uses: [
            "Modeling complex networks with clustering and heavy-tailed degrees",
            "Studying navigability and greedy routing in embedded networks",
            "Generating geometric test instances for graph algorithms",
        ],
        references: [
            "Krioukov, Papadopoulos, Kitsak, Vahdat, and Boguna, Hyperbolic Geometry of Complex Networks, Physical Review E (2010)",
            "Papadopoulos, Kitsak, Serrano, Boguna, and Krioukov, Popularity versus Similarity in Growing Networks, Nature (2012)",
            "Aldecoa, Orsini, and Krioukov, Hyperbolic graph generator, Computer Physics Communications (2015)",
        ],
        workedExample:
            "With three points sampled at radii 0.2, 1.5, and 2.0 and angles 0, 1, and 2 radians, the pair at radii 0.2 and 1.5 usually has the smallest hyperbolic distance because both the radial gap and the angular separation are moderate. If that distance is at most R an edge is drawn, while the two outer points, separated radially and angularly, may exceed R and stay disconnected.",
    },
};

export default module;
