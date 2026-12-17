/**
 * swendsen-wang-cluster.ts – Swendsen-Wang Cluster Update
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Swendsen-Wang algorithm is a cluster Markov chain for the Ising and
 * Potts models. For one sweep it walks every edge whose endpoints carry the
 * same spin and puts a bond there with probability 1 - exp(-beta * J), the
 * Fortuin-Kasteleyn bond probability. The connected components of the bond
 * graph are then flipped independently with probability one half. Flipping
 * whole clusters instead of single spins moves the chain across energy
 * barriers, so it decorrelates far faster than the single-spin Glauber
 * dynamics near a phase transition.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) per sweep with union-find
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bonded edges are YELLOW (active); unbonded edges stay gray.
 *   - The vertices of one cluster share a palette state.
 *   - Flipped vertices flash PURPLE (pivot) in the update frame.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C", "F"],
    C: ["B", "D", "G"],
    D: ["C", "H"],
    E: ["A", "F"],
    F: ["E", "B", "G"],
    G: ["F", "C", "H"],
    H: ["G", "D"],
};

const DEFAULT_SPINS: Record<string, number> = { A: 0, B: 1, C: 0, D: 1, E: 1, F: 0, G: 1, H: 0 };

const PALETTE: EntityState[] = ["sorted", "visited", "highlight", "comparing", "active", "pivot"];

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function normalize(input: unknown): {
    adjacency: Record<string, string[]>;
    spins: Record<string, number>;
    beta: number;
    coupling: number;
    sweeps: number;
    seed: number;
} {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            spins?: Record<string, number>;
            beta?: number;
            coupling?: number;
            sweeps?: number;
            seed?: number;
        } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    const requested = task.spins ?? DEFAULT_SPINS;
    const spins: Record<string, number> = {};
    for (const label of labels) spins[label] = ((Math.floor(requested[label] ?? 0) % 2) + 2) % 2;
    return {
        adjacency,
        spins,
        beta: typeof task.beta === "number" ? task.beta : 1,
        coupling: typeof task.coupling === "number" ? task.coupling : 1,
        sweeps: Math.max(1, Math.min(20, typeof task.sweeps === "number" ? task.sweeps : 3)),
        seed: typeof task.seed === "number" ? task.seed : 0x2545f491,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { adjacency, spins: initialSpins, beta, coupling, sweeps, seed } = normalize(input);
    const labels = Object.keys(adjacency);
    const spins = new Map<string, number>(labels.map((label) => [label, initialSpins[label] ?? 0]));
    const pairs: Array<[string, string]> = [];
    for (const u of labels) for (const v of adjacency[u] ?? []) if (u < v) pairs.push([u, v]);

    const nodes: VisualEntity[] = labels.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const rand = lcg(seed);
    const bondProbability = 1 - Math.exp(-beta * coupling);

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState>,
        edgeStates: Map<string, EntityState>,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node, state: states.get(node.label) ?? "idle" })),
        edges: edges.map((edge) => ({ ...edge, state: edgeStates.get(edge.id) ?? "idle" })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const spinText = () => labels.map((label) => `${label}:${spins.get(label)}`).join(",");
    const magnetization = () =>
        labels.reduce((sum, label) => sum + ((spins.get(label) ?? 0) === 0 ? 1 : -1), 0);
    const spinStates = (): Map<string, EntityState> =>
        new Map(
            labels.map((label) => [label, (spins.get(label) ?? 0) === 0 ? "visited" : "highlight"]),
        );

    yield snapshot(
        "Start from the current spin assignment and a seeded random stream.",
        0,
        spinStates(),
        new Map(),
        {
            spins: spinText(),
            magnetization: magnetization(),
            beta,
            coupling,
            bondProbability,
            sweeps,
        },
    );
    step += 1;

    for (let sweep = 0; sweep < sweeps; sweep += 1) {
        // Bond percolation on equal-spin edges.
        const bonded: Array<[string, string]> = [];
        const edgeStates = new Map<string, EntityState>();
        for (const [u, v] of pairs) {
            const same = spins.get(u) === spins.get(v);
            const bond = same && rand() < bondProbability;
            if (bond) bonded.push([u, v]);
            edgeStates.set(`edge-${u}-${v}`, bond ? "active" : "idle");
        }
        yield snapshot(
            `Sweep ${sweep + 1}: bond equal-spin edges with probability ${bondProbability.toFixed(3)}.`,
            1,
            spinStates(),
            edgeStates,
            {
                bonds: bonded.map(([u, v]) => `${u}-${v}`).join(";"),
                bonded: bonded.length,
                bondProbability,
                sweep: sweep + 1,
                spins: spinText(),
            },
        );
        step += 1;

        // Union-find over bonded edges.
        const parent = new Map<string, string>(labels.map((label) => [label, label]));
        const find = (x: string): string => {
            let root = x;
            while (parent.get(root) !== root) root = parent.get(root) as string;
            while (parent.get(x) !== root) {
                const next = parent.get(x) as string;
                parent.set(x, root);
                x = next;
            }
            return root;
        };
        for (const [u, v] of bonded) {
            const ru = find(u);
            const rv = find(v);
            if (ru !== rv) parent.set(ru < rv ? rv : ru, ru < rv ? ru : rv);
        }
        const clusters = new Map<string, string[]>();
        for (const label of labels) {
            const root = find(label);
            const list = clusters.get(root);
            if (list) list.push(label);
            else clusters.set(root, [label]);
        }
        const clusterList = [...clusters.values()]
            .map((members) => members.sort())
            .sort((a, b) => (a[0] ?? "").localeCompare(b[0] ?? ""));

        const clusterStates = new Map<string, EntityState>();
        clusterList.forEach((members, index) => {
            const state = PALETTE[index % PALETTE.length] as EntityState;
            for (const member of members) clusterStates.set(member, state);
        });
        yield snapshot(
            `Union-find finds ${clusterList.length} cluster(s) of the bond graph.`,
            2,
            clusterStates,
            edgeStates,
            {
                clusters: clusterList.map((members) => members.join(",")).join("|"),
                clusterCount: clusterList.length,
                sweep: sweep + 1,
            },
        );
        step += 1;

        const flipped: string[] = [];
        for (const members of clusterList) {
            if (rand() < 0.5) {
                flipped.push(...members);
                for (const member of members) spins.set(member, 1 - (spins.get(member) ?? 0));
            }
        }
        const flipStates = new Map<string, EntityState>();
        for (const label of labels) {
            if (flipped.includes(label)) flipStates.set(label, "pivot");
            else flipStates.set(label, (spins.get(label) ?? 0) === 0 ? "visited" : "highlight");
        }
        yield snapshot(
            `Flip ${flipped.length} vertex(es) in ${clusterList.filter((members) => members.some((m) => flipped.includes(m))).length} cluster(s).`,
            3,
            flipStates,
            edgeStates,
            {
                flipped: flipped.sort().join(","),
                clusters: clusterList.map((members) => members.join(",")).join("|"),
                sweep: sweep + 1,
            },
        );
        step += 1;

        yield snapshot(
            `Sweep ${sweep + 1} done: magnetization ${magnetization()}.`,
            4,
            spinStates(),
            new Map(),
            {
                spins: spinText(),
                magnetization: magnetization(),
                sweep: sweep + 1,
            },
        );
        step += 1;
    }

    yield snapshot(
        `Done after ${sweeps} sweep(s); the final magnetization is ${magnetization()}.`,
        5,
        new Map(labels.map((label) => [label, "sorted" as EntityState])),
        new Map(),
        {
            spins: spinText(),
            magnetization: magnetization(),
            sweeps,
        },
    );
}

const module: AlgorithmModule = {
    id: "swendsen-wang-cluster",
    name: "Swendsen-Wang Cluster Update",
    category: "graph",
    complexity: { time: "O(V + E) per sweep", space: "O(V + E)" },
    defaultInput: {
        graph: DEFAULT_GRAPH,
        spins: DEFAULT_SPINS,
        beta: 1,
        coupling: 1,
        sweeps: 3,
        seed: 624000,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the current spin assignment and a seeded random stream",
        "for each edge whose endpoints share a spin, add a bond with probability 1 - exp(-beta*J)",
        "find the connected components of the bond graph with union-find",
        "flip the spin of each component independently with probability 1/2",
        "the new spin assignment is the next state of the Markov chain",
        "done: repeat for as many sweeps as requested",
    ],
    education: {
        intuition:
            "Single-spin updates crawl: to change a large ordered region one spin must flip against all of its neighbors. Swendsen-Wang instead looks at the domains of equal spin, glues each domain into random clusters, and flips whole clusters at once. The bond probability is high at low temperature, so clusters grow large and the chain moves between ordered phases easily; at high temperature almost nothing is bonded and every spin flips on its own.",
        invariants: [
            "An edge is bonded only when its endpoints currently share a spin.",
            "Each cluster is exactly a connected component of the bonded edges.",
            "Every vertex of a flipped cluster toggles its spin, and no other vertex changes.",
        ],
        correctness:
            "The joint distribution of bonds and spins is the Fortuin-Kasteleyn random-cluster representation of the Potts model. Conditional on the spins, bonds are independent on equal-spin edges with probability 1 - exp(-beta J); conditional on the bonds, the spin of each cluster is uniform over the q colors. Flipping each Ising cluster with probability one half samples that conditional exactly, so the composite update leaves the Ising Gibbs distribution invariant. This is detailed balance for the augmented bond-spin chain.",
        complexityRationale:
            "One sweep examines every edge once for bonding, does O(E) union-find operations with path compression, and touches every vertex when labeling and flipping clusters. That is O(V + E) per sweep, and the bond set, parent array, and cluster lists use O(V + E) space.",
        uses: [
            "Monte Carlo simulation of Ising, Potts, and random-cluster models",
            "Studying phase transitions and cluster structure in networks",
            "Sampling spin configurations for statistical-physics visualization",
        ],
        references: [
            "Swendsen and Wang, Nonuniversal Critical Dynamics in Monte Carlo Simulations, 1987",
            "Edwards and Sokal, Generalization of the Fortuin-Kasteleyn-Swendsen-Wang Representation, 1988",
            "Fortuin and Kasteleyn, On the Random-Cluster Model, 1972",
        ],
        workedExample:
            "On a square with spins 0, 0, 1, 1 in a ring, the two equal-spin edges may bond while the other two cannot. If both bond, the bond graph has two components of size two; each flips with probability one half, so the magnetization after one sweep is one of 0, 2, or -2. At beta = 0 no edge bonds, so every vertex is its own cluster and the sweep just randomizes all four spins independently.",
    },
};

export default module;
