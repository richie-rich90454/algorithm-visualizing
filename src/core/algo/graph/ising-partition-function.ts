/**
 * ising-partition-function.ts - Ising Partition Function by Exhaustive Sum
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Put a spin of plus or minus one on every vertex. For the ferromagnetic Ising
 * model the energy of a configuration is minus the sum of spin products over
 * edges, and its Boltzmann weight is exp(minus beta times the energy). The
 * partition function is the sum of all weights; it normalizes the model and
 * encodes its thermodynamics. This module enumerates all 2^n configurations,
 * accumulates the weights, and tracks the ground state and its degeneracy.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * E) to score every spin assignment
 *   Space: O(V + E) for the graph, spins, and running totals
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Spin-up vertices are BLUE (active), spin-down are ORANGE (visited).
 *   - Aligned edges are CYAN (path); frustrated edges are YELLOW (comparing).
 *   - meta tracks magnetization, energy, weight, and the running Z.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Z equals 2^n for an empty graph.
 *   - A single edge contributes 4 cosh(beta) for two vertices.
 *   - Symmetry makes the average magnetization zero without an external field.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adj = Record<string, string[]>;

const MAX_ASSIGNMENT_FRAMES = 2000;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: Adj; beta?: number } | null) ?? {};
    const adjacency: Adj = task.adjacency ?? {
        A: ["B", "C"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D"],
        D: ["B", "C"],
    };
    const beta = typeof task.beta === "number" && Number.isFinite(task.beta) ? task.beta : 0.6;
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const index = new Map(vertices.map((v, i) => [v, i] as const));
    const nodes = makeGraphNodes(vertices);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const seen = new Set<string>();
    const edges: Array<{ a: string; b: string; id: string; ia: number; ib: number }> = [];
    for (const a of vertices) {
        for (const raw of adjacency[a] ?? []) {
            const b = String(raw);
            if (!index.has(b) || a === b) continue;
            const key = [a, b].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push({
                a,
                b,
                id: `edge-${key.replace("|", "-")}`,
                ia: index.get(a) as number,
                ib: index.get(b) as number,
            });
        }
    }

    const n = vertices.length;
    const total = n <= 20 ? 1 << n : 1 << 20;
    const exact = n <= 20;

    let step = 0;
    let partition = 0;
    let groundEnergy = Number.POSITIVE_INFINITY;
    let degeneracy = 0;

    const snap = (
        description: string,
        line: number,
        spins: number[],
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const i = index.get(String(node.value));
            const spin = i === undefined ? 1 : (spins[i] ?? 1);
            node.state = spin === 1 ? "active" : "visited";
            node.metadata.spin = spin;
        }
        const visualEdges = edges.map((e) => ({
            id: e.id,
            sourceId: `node-${e.a}`,
            targetId: `node-${e.b}`,
            label: "",
            state:
                (spins[e.ia] ?? 1) === (spins[e.ib] ?? 1)
                    ? ("path" as EntityState)
                    : ("comparing" as EntityState),
            directed: false,
        }));
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                partitionFunction: partition,
                groundStateEnergy: Number.isFinite(groundEnergy) ? groundEnergy : 0,
                degeneracy,
                ...meta,
            },
        };
    };

    const firstSpins = new Array<number>(n).fill(1);
    yield snap(
        `Enumerate all ${total} spin assignments${exact ? "" : " (capped)"} with beta = ${beta}.`,
        0,
        firstSpins,
        { configurations: total, exact },
    );
    step += 1;

    let first = true;
    let shown = 0;
    for (let mask = 0; mask < total; mask += 1) {
        const spins = vertices.map((_v, i) => (((mask >> i) & 1) === 1 ? 1 : -1));
        let product = 0;
        for (const e of edges) product += spins[e.ia] * spins[e.ib];
        const magnetization = spins.reduce((acc, s) => acc + s, 0);
        const energy = product === 0 ? 0 : -product;
        const weight = Math.exp(beta * product);

        if (first) {
            yield snap(`First assignment: edge product sum is ${product}.`, 1, spins, {
                product,
                energy,
                magnetization,
            });
            step += 1;
            yield snap(
                `Boltzmann weight = exp(${beta} * ${product}) = ${weight.toFixed(4)}.`,
                2,
                spins,
                { product, energy, weight, magnetization },
            );
            step += 1;
            first = false;
        }

        partition += weight;
        if (shown < MAX_ASSIGNMENT_FRAMES) {
            shown += 1;
            yield snap(
                `Add weight ${weight.toFixed(4)} (energy ${energy}); running Z = ${partition.toFixed(4)}.`,
                3,
                spins,
                { product, energy, weight, magnetization, assignment: spins.join(",") },
            );
            step += 1;
        }

        if (energy < groundEnergy) {
            groundEnergy = energy;
            degeneracy = 1;
            yield snap(`New ground state: energy ${energy}, first witness.`, 4, spins, {
                energy,
                degeneracy,
            });
            step += 1;
        } else if (energy === groundEnergy) {
            degeneracy += 1;
        }
    }

    const groundWeight = Math.exp(-beta * groundEnergy);
    // beta times the energy can overflow exp, leaving Z and the ground weight
    // both infinite; their ratio is then indeterminate rather than a probability.
    const rawProbability = (degeneracy * groundWeight) / partition;
    const groundProbability = Number.isFinite(rawProbability) ? rawProbability : 0;
    yield snap(
        exact
            ? `Divide weights by Z: the ground state has probability ${groundProbability.toFixed(4)}.`
            : `Divide weights by the partial sum: the ground state has probability ${groundProbability.toFixed(4)} over the first ${total} assignments.`,
        5,
        firstSpins,
        {
            groundProbability,
        },
    );
    step += 1;

    const node = byId.get(`node-${vertices[0] ?? ""}`);
    if (node) node.state = "sorted";
    yield {
        stepNumber: step,
        entities: nodes.map((node2) => ({ ...node2 })),
        edges: edges.map((e) => ({
            id: e.id,
            sourceId: `node-${e.a}`,
            targetId: `node-${e.b}`,
            label: "",
            state: "idle" as EntityState,
            directed: false,
        })),
        description: exact
            ? `Z = ${partition.toFixed(6)}; ground-state energy ${groundEnergy} with degeneracy ${degeneracy}.`
            : `Partial Z = ${partition.toFixed(6)} over ${total} of 2^${n} assignments; best energy so far ${groundEnergy} with degeneracy ${degeneracy}.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: {
            partitionFunction: partition,
            groundStateEnergy: groundEnergy,
            degeneracy,
            groundProbability,
            beta,
            exact,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every spin configuration has an energy determined by how many neighboring spins agree. Configurations with lower energy get a larger Boltzmann weight, and summing all weights gives the partition function, a single number that generates the model's thermodynamic quantities.",
        invariants: [
            "Every one of the 2^n spin assignments is visited exactly once, except that graphs above 20 vertices are capped at 2^20 assignments.",
            "The running partition function is the sum of the weights seen so far.",
            "The recorded ground energy never increases.",
        ],
        correctness:
            "The loop ranges over all bit patterns, and each pattern maps to one assignment of plus or minus spins, so the sum is exactly over the full configuration space. The weight uses the same energy that is reported, and the ground state is updated only on a strictly lower energy, with ties counted as degeneracy. Hence Z, the minimum energy, and its multiplicity are correct.",
        complexityRationale:
            "There are 2^V assignments and each one scans E edges, so the time is O(2^V * E). The graph, the current spin array, and the running scalars need O(V + E) space.",
        uses: [
            "Estimating magnetization and susceptibility in statistical physics",
            "A testbed for exact versus Monte Carlo inference",
            "Modeling interacting units in network science",
        ],
        references: [
            "Ising, Beitrag zur Theorie des Ferromagnetismus, 1925",
            "McCoy and Wu, The Two-Dimensional Ising Model, 1973",
        ],
        workedExample:
            "For two vertices joined by one edge, the four assignments have products 1, -1, -1, 1, so Z = 2 e^beta + 2 e^(-beta) = 4 cosh(beta). The two aligned assignments have energy -1 and form the degenerate ground state.",
    },
    id: "ising-partition-function",
    name: "Ising Partition Function",
    category: "graph",
    complexity: { time: "O(2^V * E)", space: "O(V + E)" },
    defaultInput: {
        adjacency: {
            A: ["B", "C"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["B", "C"],
        },
        beta: 0.6,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "enumerate all spin assignments of the vertices",
        "compute the edge product sum for each assignment",
        "turn it into the Boltzmann weight exp of beta times that sum",
        "accumulate the weight into the partition function",
        "track the lowest energy and count its degenerate states",
        "after enumeration, divide each weight by Z for probabilities",
        "report Z, the ground-state energy, and its degeneracy",
    ],
};

export default module;
