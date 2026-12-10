/**
 * degroot-consensus.ts – DeGroot Opinion Dynamics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every vertex holds a real opinion. In one round, each vertex replaces its
 * opinion with the average over itself and its neighbors. Repeating this
 * linear update drives a connected graph to consensus, because the averaging
 * matrix is stochastic and, with self-loops, primitive. The limiting value is
 * a weighted average of the initial opinions: the weight of a vertex is its
 * degree plus one, the stationary measure of the lazy random walk.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R · (V + E)) for R rounds
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices above their component consensus are BLUE (active).
 *   - Vertices below it are ORANGE (visited).
 *   - During an update every vertex is YELLOW (comparing); at convergence
 *     every vertex is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each round is a convex combination, so opinions stay inside the
 *     initial minimum and maximum.
 *   - The weighted sum with weights degree + 1 is conserved.
 *   - A connected graph converges to a single opinion.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency; opinions?: Record<string, number> } | null) ?? {};
    const raw: Adjacency = task.graph ?? {
        A: ["B", "E", "C"],
        B: ["A", "C"],
        C: ["B", "D", "A"],
        D: ["C", "E"],
        E: ["D", "A"],
    };

    const neighbors = new Map<string, Set<string>>();
    for (const [from, targets] of Object.entries(raw)) {
        if (!neighbors.has(from)) {
            neighbors.set(from, new Set());
        }
        for (const to of targets) {
            if (from === to) {
                continue;
            }
            neighbors.get(from)?.add(to);
            if (!neighbors.has(to)) {
                neighbors.set(to, new Set());
            }
            neighbors.get(to)?.add(from);
        }
    }
    const labels = [...neighbors.keys()].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const undirected: Adjacency = {};
    for (const label of labels) {
        undirected[label] = [...(neighbors.get(label) ?? [])].sort();
    }
    const degree = labels.map((label) => neighbors.get(label)?.size ?? 0);
    const weight = degree.map((d) => d + 1);
    const totalWeight = weight.reduce((a, b) => a + b, 0);

    const given = task.opinions ?? {};
    let opinions = labels.map((label, i) => given[label] ?? i + 1);

    const component = Array<number>(n).fill(-1);
    let components = 0;
    for (let s = 0; s < n; s += 1) {
        if (component[s] !== -1) {
            continue;
        }
        component[s] = components;
        const queue = [s];
        while (queue.length > 0) {
            const v = queue.shift() as number;
            for (const w of neighbors.get(labels[v] as string) ?? []) {
                const j = index.get(w) as number;
                if (component[j] === -1) {
                    component[j] = components;
                    queue.push(j);
                }
            }
        }
        components += 1;
    }

    const consensusValues = (values: number[]): number[] => {
        const sums = Array<number>(components).fill(0);
        const totals = Array<number>(components).fill(0);
        for (let i = 0; i < n; i += 1) {
            const c = component[i] as number;
            sums[c] = (sums[c] as number) + (weight[i] as number) * (values[i] as number);
            totals[c] = (totals[c] as number) + (weight[i] as number);
        }
        return sums.map((sum, c) =>
            (totals[c] as number) === 0 ? 0 : sum / (totals[c] as number),
        );
    };

    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(undirected);
    const target = consensusValues(opinions);

    let step = 0;
    let round = 0;
    const snap = (
        description: string,
        line: number,
        values: number[],
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const i = index.get(String(node.value)) ?? 0;
            const goal = target[component[i] as number] as number;
            node.label = `${labels[i]} = ${(values[i] as number).toFixed(4)}`;
            node.state =
                line === 5
                    ? "sorted"
                    : line === 2
                      ? "comparing"
                      : Math.abs((values[i] as number) - goal) < 1e-6
                        ? "sorted"
                        : (values[i] as number) > goal
                          ? "active"
                          : "visited";
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                round,
                opinions: Object.fromEntries(
                    labels.map((label, i) => [label, values[i] as number]),
                ),
                consensus: consensusValues(values).map((v) => Number(v.toFixed(6))),
                ...meta,
            },
        };
    };
    const emit = (
        description: string,
        line: number,
        values: number[],
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame = snap(description, line, values, meta);
        step += 1;
        return frame;
    };

    if (n === 0) {
        yield emit("Done: no vertices, so there is no opinion to average.", 5, []);
        return;
    }

    yield emit(
        `Initial opinions ${labels.map((label, i) => `${label}=${opinions[i]}`).join(", ")} on ${components} component(s).`,
        0,
        opinions,
        { weights: Object.fromEntries(labels.map((label, i) => [label, weight[i] as number])) },
    );

    let maxChange = Infinity;
    const maxRounds = 100;
    const epsilon = 1e-9;

    while (round < maxRounds) {
        round += 1;
        yield emit(`Round ${round}: prepare the simultaneous update.`, 1, opinions, {
            maxChange: Number.isFinite(maxChange) ? maxChange : -1,
        });

        const next = labels.map((label, i) => {
            const members = [
                i,
                ...[...(neighbors.get(label) ?? [])].map((v) => index.get(v) as number),
            ];
            const total = members.reduce((sum, j) => sum + (opinions[j] as number), 0);
            return total / members.length;
        });
        yield emit(`Each vertex averages itself with its neighbors (degree + 1 terms).`, 2, next, {
            averaging: "closed neighborhood",
        });

        maxChange = Math.max(...next.map((value, i) => Math.abs(value - (opinions[i] as number))));
        opinions = next;
        yield emit(
            `Replace every opinion at once: largest change ${maxChange.toExponential(2)}.`,
            3,
            opinions,
            {
                maxChange,
            },
        );

        const converged = maxChange < epsilon;
        yield emit(
            converged
                ? `Largest change is below ε: the iteration has converged.`
                : `Largest change is above ε: continue.`,
            4,
            opinions,
            { maxChange, converged },
        );
        if (converged) {
            break;
        }
    }

    const finalConsensus = consensusValues(opinions);
    yield emit(
        components === 1
            ? `Done: consensus ${(finalConsensus[0] as number).toFixed(6)} after ${round} round(s).`
            : `Done: component consensuses [${finalConsensus.map((v) => v.toFixed(4)).join(", ")}] after ${round} round(s).`,
        5,
        opinions,
        {
            consensusExact: labels.map((_, i) =>
                Number((target[component[i] as number] as number).toFixed(9)),
            ),
            totalWeight,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Averaging pulls neighbors together. With a self-loop in the average, no vertex oscillates, and a connected graph has a single direction to settle into: all opinions equal. The settled value is not the plain mean unless the graph is regular; each vertex's pull is proportional to its degree plus one, so dense vertices carry more weight.",
        invariants: [
            "Every round is a convex combination: the minimum never decreases and the maximum never increases.",
            "The weighted sum Σ (degree + 1) x(i) is preserved exactly.",
            "Vertices in different components never exchange opinions.",
        ],
        correctness:
            "The update matrix is row-stochastic with positive diagonal, hence primitive on each component. Perron-Frobenius gives a single eigenvalue 1 whose left eigenvector is proportional to degree + 1, and all other eigenvalues have modulus below 1. Therefore the opinions converge to that eigenvector's weighted average within each component, and the algorithm's consensus formula is exactly that average.",
        complexityRationale:
            "One round touches each vertex once and each edge twice, O(V + E), and R rounds cost O(R(V + E)). The graph, degree, weight, and opinion arrays use O(V + E) space.",
        uses: [
            "Modeling opinion formation and information aggregation",
            "Distributed averaging in sensor networks",
            "Smoothing signals over a graph",
            "Teaching convergence of Markov chains",
        ],
        references: [
            "DeGroot, Reaching a consensus (1974)",
            "Golub and Jackson, Naive learning in social networks and the wisdom of crowds (2010)",
            "Levin, Peres, and Wilmer, Markov Chains and Mixing Times (2009)",
        ],
        workedExample:
            "On a 5-cycle with one chord and initial opinions 1, 2, 3, 4, 10, the weights are 4, 3, 4, 3, 3 and the consensus is (4·1 + 3·2 + 4·3 + 3·4 + 3·10) / 17 = 64/17 ≈ 3.7647. Every round keeps that weighted sum fixed while shrinking the spread.",
    },
    id: "degroot-consensus",
    name: "DeGroot Consensus",
    category: "graph",
    complexity: { time: "O(R · (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "E", "C"],
            B: ["A", "C"],
            C: ["B", "D", "A"],
            D: ["C", "E"],
            E: ["D", "A"],
        },
        opinions: { A: 1, B: 2, C: 3, D: 4, E: 10 },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and the initial opinion x(i) of each vertex",
        "for each round t = 0, 1, ...",
        "for each vertex i, average the opinions of i and its neighbors",
        "replace all opinions simultaneously by those averages",
        "stop when the largest change is below ε",
        "done: every opinion equals the consensus Σ π(i) x(i) / Σ π(i)",
    ],
};

export default module;
