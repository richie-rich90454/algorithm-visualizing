/**
 * wolff-cluster-algorithm.ts – Wolff Single-Cluster Ising Update
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Wolff algorithm samples the ferromagnetic Ising model with cluster
 * moves. It picks a random spin, grows a cluster around it, and flips the whole
 * cluster at once. A neighbor with the same orientation joins the cluster with
 * probability
 *
 *   p = 1 − exp(−2βJ),   β = 1/T,   J = 1,
 *
 * which is exactly the probability that makes the cluster flip satisfy
 * detailed balance. Because an entire correlated region flips together,
 * clusters decorrelate the configuration much faster than single-spin
 * Glauber updates near the critical temperature.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(moves · E[cluster size + boundary]) per run
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Spins with orientation +1 are GREEN (sorted); −1 are BLUE (highlight).
 *   - The cluster is PURPLE (pivot).
 *   - The neighbor currently being tested is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every spin is always +1 or −1.
 *   - A flip changes only spins inside the grown cluster, and they all had the
 *     seed's orientation before the flip.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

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
    const task =
        (input as {
            n?: number;
            edges?: Array<[number, number]>;
            temperature?: number;
            seed?: number;
            moves?: number;
        } | null) ?? {};
    const n = Math.max(2, Math.min(12, Math.floor(task.n ?? 6)));
    const temperature = Math.max(0.05, task.temperature ?? 2);
    const moves = Math.max(1, Math.min(8, Math.floor(task.moves ?? 3)));
    const random = mulberry32(Math.floor(task.seed ?? 12345));
    const rawEdges = task.edges ?? [
        [0, 1],
        [0, 3],
        [1, 2],
        [1, 4],
        [2, 5],
        [3, 4],
        [4, 5],
    ];

    const adjacency: number[][] = Array.from({ length: n }, () => []);
    const seen = new Set<string>();
    for (const [u, v] of rawEdges) {
        if (
            !Number.isInteger(u) ||
            !Number.isInteger(v) ||
            u < 0 ||
            v < 0 ||
            u >= n ||
            v >= n ||
            u === v
        ) {
            continue;
        }
        const key = u < v ? `${u}-${v}` : `${v}-${u}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        adjacency[u]?.push(v);
        adjacency[v]?.push(u);
    }

    const ids = Array.from({ length: n }, (_, index) => String(index));
    const nodes = makeGraphNodes(ids);
    const edges: VisualEdge[] = [...seen].map((key) => {
        const [u, v] = key.split("-").map(Number) as [number, number];
        return {
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: "idle",
            directed: false,
        };
    });
    const spins: number[] = Array.from({ length: n }, () => (random() < 0.5 ? 1 : -1));
    const beta = 1 / temperature;
    const pAdd = 1 - Math.exp(-2 * beta);

    let step = 0;
    const magnetization = (): number => spins.reduce((sum, spin) => sum + spin, 0);
    const snapshot = (
        description: string,
        line: number,
        states: Map<number, EntityState>,
        meta: Record<string, number | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            label: (spins[Number(node.label)] ?? 1) > 0 ? "+1" : "-1",
            state: states.get(Number(node.label)) ?? "unvisited",
            metadata: { ...node.metadata, spin: spins[Number(node.label)] ?? 1 },
        })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            temperature,
            magnetization: magnetization(),
            ...meta,
        },
    });

    yield snapshot(
        `Initialize ${n} spins and set β = ${beta.toFixed(3)}; p(add) = ${pAdd.toFixed(3)}.`,
        0,
        new Map(),
    );
    step += 1;

    for (let move = 1; move <= moves; move += 1) {
        const seed = Math.floor(random() * n);
        const target = spins[seed] as number;
        const cluster: number[] = [seed];
        const inCluster = new Set<number>([seed]);
        let cursor = 0;

        const seedStates = new Map<number, EntityState>();
        seedStates.set(seed, "pivot");
        yield snapshot(
            `Move ${move}: seed the cluster at vertex ${seed} with spin ${target > 0 ? "+1" : "-1"}.`,
            1,
            seedStates,
            { move, seed, clusterSize: 1 },
        );
        step += 1;

        while (cursor < cluster.length) {
            const u = cluster[cursor] as number;
            cursor += 1;
            for (const w of adjacency[u] ?? []) {
                if (inCluster.has(w) || spins[w] !== target) {
                    continue;
                }
                const examineStates = new Map<number, EntityState>();
                for (const member of cluster) {
                    examineStates.set(member, "pivot");
                }
                examineStates.set(w, "comparing");
                yield snapshot(
                    `Neighbor ${w} has the same orientation as the cluster, so test it.`,
                    2,
                    examineStates,
                    { move, candidate: w, clusterSize: cluster.length },
                );
                step += 1;

                const accepted = random() < pAdd;
                if (accepted) {
                    inCluster.add(w);
                    cluster.push(w);
                }
                const decisionStates = new Map(examineStates);
                decisionStates.set(w, accepted ? "pivot" : "unvisited");
                yield snapshot(
                    accepted
                        ? `${w} joins the cluster (probability ${pAdd.toFixed(3)} succeeded).`
                        : `${w} stays outside the cluster (probability ${pAdd.toFixed(3)} failed).`,
                    3,
                    decisionStates,
                    { move, candidate: w, accepted, clusterSize: cluster.length },
                );
                step += 1;
            }
        }

        const closedStates = new Map<number, EntityState>();
        for (const member of cluster) {
            closedStates.set(member, "pivot");
        }
        yield snapshot(
            `No further same-orientation neighbor can join; the cluster has ${cluster.length} spin(s).`,
            4,
            closedStates,
            { move, clusterSize: cluster.length },
        );
        step += 1;

        for (const member of cluster) {
            spins[member] = (spins[member] ?? 1) * -1;
        }
        yield snapshot(
            `Flip all ${cluster.length} spins in the cluster; magnetization is now ${magnetization()}.`,
            5,
            closedStates,
            { move, flipped: true, clusterSize: cluster.length },
        );
        step += 1;

        yield snapshot(
            move < moves
                ? `Cluster move ${move} finished; draw the next seed.`
                : `All ${moves} cluster moves finished; the final magnetization is ${magnetization()}.`,
            6,
            new Map(),
            { move, clusterSize: cluster.length },
        );
        step += 1;
    }
}

const module: AlgorithmModule = {
    id: "wolff-cluster-algorithm",
    name: "Wolff Cluster Algorithm",
    category: "graph",
    complexity: { time: "O(moves (V + E)) expected", space: "O(V + E)" },
    defaultInput: {
        n: 6,
        edges: [
            [0, 1],
            [0, 3],
            [1, 2],
            [1, 4],
            [2, 5],
            [3, 4],
            [4, 5],
        ],
        temperature: 2,
        seed: 12345,
        moves: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize spins and set β = 1/T",
        "pick a random spin as the cluster seed",
        "for each neighbor of a cluster spin with the same orientation",
        "add the neighbor to the cluster with probability 1 − exp(−2β)",
        "repeat until no spin can join the cluster",
        "flip every spin in the cluster",
        "repeat for the requested number of cluster moves",
    ],
    education: {
        intuition:
            "Near a phase transition, neighboring spins are strongly correlated, so flipping one spin at a time undoes itself constantly. Wolff instead grows a correlated cluster and flips it as a unit. The acceptance probability is tuned so that the move is reversible with respect to the Boltzmann distribution, which makes the chain correct while changing many spins per step.",
        invariants: [
            "Every spin stays in {−1, +1}.",
            "All spins added to a cluster share the seed's orientation before the flip.",
            "A flip changes exactly the spins in the cluster and leaves all others untouched.",
        ],
        correctness:
            "The cluster is grown by the Fortuin-Kasteleyn percolation rule with edge probability 1 − exp(−2βJ), and the whole cluster is flipped. This move is its own inverse and satisfies detailed balance with respect to the Ising Boltzmann distribution, so the Markov chain has the correct stationary distribution. Every frame reports a state reached by exactly that procedure.",
        complexityRationale:
            "Growing one cluster touches each cluster vertex once and each incident edge at most once, so a move costs proportional to the cluster size plus its boundary. The adjacency list and spin array use O(V + E) space.",
        uses: [
            "Efficient Monte Carlo simulation of Ising and Potts models",
            "Studying critical phenomena and cluster structure",
            "Teaching detailed balance for nonlocal Markov moves",
        ],
        references: [
            "Wolff, Collective Monte Carlo Updating for Spin Systems, Physical Review Letters 62 (1989)",
            "Swendsen and Wang, Nonuniversal Critical Dynamics in Monte Carlo Simulations, Physical Review Letters 58 (1987)",
            "Newman and Barkema, Monte Carlo Methods in Statistical Physics (1999)",
        ],
        workedExample:
            "At T = 2 the edge probability is 1 − exp(−1) ≈ 0.632. Seeding at a spin +1 vertex with three same-orientation neighbors, the expected number joining is about 1.9, so a typical move flips a handful of spins instead of one. At very high T the probability approaches 0 and Wolff reduces to single-spin flips; at very low T it approaches 1 and nearly the whole component flips.",
    },
};

export default module;
