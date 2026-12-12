/**
 * pc-algorithm-causal-discovery.ts - PC Algorithm for Causal Discovery
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The PC algorithm learns a causal graph from observational data under the
 * assumptions of causal sufficiency and faithfulness. It starts with a complete
 * undirected graph and removes an edge between two variables whenever a
 * conditional independence test finds a separating set. Partial correlations
 * with Fisher's z transform supply the tests for continuous data. The recorded
 * separating sets then orient unshielded colliders, and Meek's rules propagate
 * those orientations until the graph is a stable partially directed acyclic
 * graph representing a Markov equivalence class.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d^2 * 2^d) worst case for d variables and unbounded set size
 *   Space: O(d^2) for the correlation and adjacency matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per variable with an edge for every remaining dependence.
 *   - Edges flash while tested, disappear when separated, and gain a
 *     direction when oriented.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface PcInput {
    data?: number[][];
    alpha?: number;
    maxCondSet?: number;
}

/** Abramowitz and Stegun 7.1.26 approximation to erf. */
function erf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    return sign * (1 - poly * Math.exp(-ax * ax));
}

/** Standard normal CDF. */
function normalCdf(x: number): number {
    return 0.5 * (1 + erf(x / Math.SQRT2));
}

/** Standard normal quantile by bisection. */
function normalQuantile(p: number): number {
    let low = -10;
    let high = 10;
    for (let i = 0; i < 100; i += 1) {
        const mid = (low + high) / 2;
        if (normalCdf(mid) < p) {
            low = mid;
        } else {
            high = mid;
        }
    }
    return (low + high) / 2;
}

/** Pearson correlation matrix of the columns of a data matrix. */
export function correlationMatrix(data: number[][]): number[][] {
    const rows = data.length;
    const cols = data[0]?.length ?? 0;
    const means = new Array<number>(cols).fill(0);
    for (const row of data) {
        for (let c = 0; c < cols; c += 1) {
            means[c] = (means[c] ?? 0) + (row[c] ?? 0) / rows;
        }
    }
    const cov: number[][] = Array.from({ length: cols }, () => new Array<number>(cols).fill(0));
    for (const row of data) {
        for (let a = 0; a < cols; a += 1) {
            for (let b = 0; b < cols; b += 1) {
                cov[a]![b]! +=
                    (((row[a] ?? 0) - (means[a] ?? 0)) * ((row[b] ?? 0) - (means[b] ?? 0))) / rows;
            }
        }
    }
    return cov.map((row, a) =>
        row.map((value, b) => {
            const denom = Math.sqrt((cov[a]?.[a] ?? 0) * (cov[b]?.[b] ?? 0));
            return denom === 0 ? 0 : value / denom;
        }),
    );
}

/** Partial correlation of i and j given the conditioning set via recursion. */
export function partialCorrelation(
    corr: number[][],
    i: number,
    j: number,
    conditioning: number[],
): number {
    let value = corr[i]?.[j] ?? 0;
    const done: number[] = [];
    for (const k of conditioning) {
        const rik = partialCorrelation(corr, i, k, done);
        const rjk = partialCorrelation(corr, j, k, done);
        const denom = Math.sqrt((1 - rik * rik) * (1 - rjk * rjk));
        value = denom === 0 ? 0 : (value - rik * rjk) / denom;
        done.push(k);
    }
    return Math.max(-0.999999, Math.min(0.999999, value));
}

/** All subsets of the given elements with exactly the requested size. */
function combinations(items: number[], size: number): number[][] {
    if (size === 0) {
        return [[]];
    }
    if (items.length < size) {
        return [];
    }
    const result: number[][] = [];
    const walk = (start: number, chosen: number[]): void => {
        if (chosen.length === size) {
            result.push(chosen.slice());
            return;
        }
        for (let index = start; index < items.length; index += 1) {
            chosen.push(items[index]!);
            walk(index + 1, chosen);
            chosen.pop();
        }
    };
    walk(0, []);
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PcInput | null) ?? {};
    const data =
        Array.isArray(task.data) && task.data.length >= 5
            ? task.data
            : [
                  [0.537, -0.469, -0.771],
                  [-0.633, 0.739, -0.344],
                  [0.398, 1.073, 1.657],
                  [-0.187, 0.067, -0.448],
                  [-0.418, -0.083, 0.401],
                  [0.318, -0.531, 0.571],
                  [0.319, -0.33, -0.873],
                  [-0.247, 0.339, 0.717],
                  [0.785, 0.359, 1.754],
                  [0.221, -0.049, -0.197],
                  [0.223, 0.33, 1.058],
                  [-0.838, -0.015, -1.53],
                  [0.726, -0.271, -0.194],
                  [0.266, 0.708, 0.499],
                  [0.307, 0.132, -0.093],
                  [0.278, 0.106, 0.031],
                  [0.35, 0.167, 0.655],
                  [-0.087, 0.105, -0.721],
                  [-0.241, 0.133, -1.088],
                  [-0.022, 0.606, 0.922],
                  [-0.207, -1.012, -1.165],
                  [-0.223, -0.214, -0.289],
                  [0.074, 1.027, 0.99],
                  [0.15, -0.147, 0.465],
                  [0.009, -0.145, 0.105],
                  [0.1, 0.353, 0.325],
                  [0.244, 0.191, -0.033],
                  [0.379, -0.357, -0.367],
                  [0.604, 0.294, 0.145],
                  [0.242, -0.672, -0.372],
                  [0.413, -0.354, -0.21],
                  [-0.527, -0.247, 0.094],
                  [-0.333, -0.096, -0.092],
                  [-0.005, 0.053, -0.261],
                  [-0.771, 0.663, -0.843],
                  [0.189, 0.406, 1.013],
              ];
    const alpha = typeof task.alpha === "number" ? Math.max(1e-6, Math.min(0.5, task.alpha)) : 0.05;
    const d = data[0]?.length ?? 0;
    const maxCondSet =
        typeof task.maxCondSet === "number"
            ? Math.max(0, Math.min(d - 2, Math.floor(task.maxCondSet)))
            : Math.min(3, Math.max(0, d - 2));
    const critical = normalQuantile(1 - alpha / 2);

    const corr = correlationMatrix(data);
    const adjacent: boolean[][] = Array.from({ length: d }, () => new Array<boolean>(d).fill(true));
    for (let i = 0; i < d; i += 1) {
        adjacent[i]![i] = false;
    }
    const arrow: boolean[][] = Array.from({ length: d }, () => new Array<boolean>(d).fill(false));
    const separating: number[][][] = Array.from({ length: d }, () =>
        Array.from({ length: d }, () => [] as number[]),
    );

    const makeNodes = (active: number, tested: number[]): VisualEntity[] =>
        Array.from({ length: d }, (_, index) => ({
            id: `node-${index}`,
            type: "node" as const,
            label: `X${index}`,
            value: `X${index}`,
            state:
                index === active
                    ? ("highlight" as const)
                    : tested.includes(index)
                      ? ("comparing" as const)
                      : ("unvisited" as const),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        }));
    const makeEdges = (testedPair: number[] | null): VisualEdge[] => {
        const edges: VisualEdge[] = [];
        for (let i = 0; i < d; i += 1) {
            for (let j = i + 1; j < d; j += 1) {
                if (!adjacent[i]?.[j]) {
                    continue;
                }
                const forward = arrow[i]?.[j] ?? false;
                const backward = arrow[j]?.[i] ?? false;
                const directed = forward !== backward;
                const source = forward ? i : j;
                const target = forward ? j : i;
                const state: EntityState =
                    testedPair && testedPair.includes(i) && testedPair.includes(j)
                        ? "comparing"
                        : directed
                          ? "path"
                          : "idle";
                edges.push({
                    id: `edge-${i}-${j}`,
                    sourceId: `node-${source}`,
                    targetId: `node-${target}`,
                    label: directed ? `${source}->${target}` : "",
                    state,
                    directed,
                });
            }
        }
        return edges;
    };
    const edgeTable = (): number[][] => {
        const rows: number[][] = [];
        for (let i = 0; i < d; i += 1) {
            for (let j = i + 1; j < d; j += 1) {
                if (adjacent[i]?.[j]) {
                    rows.push([i, j, arrow[i]?.[j] ? 1 : arrow[j]?.[i] ? 2 : 0]);
                }
            }
        }
        return rows;
    };
    const sepsetTable = (): number[][] => {
        const rows: number[][] = [];
        for (let i = 0; i < d; i += 1) {
            for (let j = i + 1; j < d; j += 1) {
                if ((separating[i]?.[j] ?? []).length > 0 || !adjacent[i]?.[j]) {
                    rows.push([i, j, ...(separating[i]?.[j] ?? [])]);
                }
            }
        }
        return rows;
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeNodes(-1, []),
        edges: makeEdges(null),
        description: `Standardize ${data.length} samples over ${d} variables and compute the correlation matrix.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: {
            d,
            samples: data.length,
            alpha,
            critical,
            correlation: corr.map((row) => row.slice()),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(-1, []),
        edges: makeEdges(null),
        description: `Start from the complete undirected graph on ${d} variables.`,
        codeLineNumber: 1,
        layout: "graph",
        meta: { d, adjacentPairs: (d * (d - 1)) / 2, edgeTable: edgeTable() },
    };
    step += 1;

    let testFrames = 0;
    const testCap = 80;
    for (let level = 0; level <= maxCondSet; level += 1) {
        let removedAtLevel = 0;
        for (let i = 0; i < d; i += 1) {
            for (let j = i + 1; j < d; j += 1) {
                if (!adjacent[i]?.[j]) {
                    continue;
                }
                const neighbors = [];
                for (let k = 0; k < d; k += 1) {
                    if (k !== j && adjacent[i]?.[k]) {
                        neighbors.push(k);
                    }
                }
                for (const subset of combinations(neighbors, level)) {
                    const r = partialCorrelation(corr, i, j, subset);
                    const dof = data.length - subset.length - 3;
                    const z = dof > 0 ? 0.5 * Math.log((1 + r) / (1 - r)) * Math.sqrt(dof) : 0;
                    const independent = Math.abs(z) < critical;
                    if (testFrames < testCap) {
                        yield {
                            stepNumber: step,
                            entities: makeNodes(-1, [i, j]),
                            edges: makeEdges([i, j]),
                            description: `Test X${i} and X${j} given {${subset.join(", ")}}: partial r=${r.toFixed(4)}, |z|=${Math.abs(z).toFixed(3)} versus ${critical.toFixed(3)}.`,
                            codeLineNumber: 2,
                            layout: "graph",
                            meta: {
                                pair: [i, j],
                                conditioning: subset.slice(),
                                partial: r,
                                z: Math.abs(z),
                                critical,
                                independent,
                            },
                        };
                        step += 1;
                        testFrames += 1;
                    }
                    if (independent) {
                        adjacent[i]![j] = false;
                        adjacent[j]![i] = false;
                        separating[i]![j] = subset.slice();
                        separating[j]![i] = subset.slice();
                        removedAtLevel += 1;
                        yield {
                            stepNumber: step,
                            entities: makeNodes(-1, [i, j]),
                            edges: makeEdges(null),
                            description: `Remove X${i} - X${j}; the separating set is {${subset.join(", ")}}.`,
                            codeLineNumber: 3,
                            layout: "graph",
                            meta: {
                                pair: [i, j],
                                separatingSet: subset.slice(),
                                edgeTable: edgeTable(),
                            },
                        };
                        step += 1;
                        break;
                    }
                }
            }
        }
        if (removedAtLevel === 0) {
            break;
        }
    }

    const orient = (i: number, j: number): void => {
        arrow[i]![j] = true;
        arrow[j]![i] = false;
    };
    const createsCycle = (from: number, to: number): boolean => {
        const stack = [to];
        const seen = new Set<number>();
        while (stack.length > 0) {
            const current = stack.pop()!;
            if (current === from) {
                return true;
            }
            if (seen.has(current)) {
                continue;
            }
            seen.add(current);
            for (let next = 0; next < d; next += 1) {
                if (arrow[current]?.[next]) {
                    stack.push(next);
                }
            }
        }
        return false;
    };

    let orientationFrames = 0;
    const orientationCap = 40;
    for (let i = 0; i < d; i += 1) {
        for (let j = i + 1; j < d; j += 1) {
            if (adjacent[i]?.[j]) {
                continue;
            }
            const sep = separating[i]?.[j] ?? [];
            for (let k = 0; k < d; k += 1) {
                if (!adjacent[i]?.[k] || !adjacent[j]?.[k] || sep.includes(k)) {
                    continue;
                }
                if (arrow[k]?.[i] || arrow[k]?.[j]) {
                    continue;
                }
                if (createsCycle(i, k) || createsCycle(j, k)) {
                    continue;
                }
                orient(i, k);
                orient(j, k);
                if (orientationFrames < orientationCap) {
                    yield {
                        stepNumber: step,
                        entities: makeNodes(k, [i, j]),
                        edges: makeEdges(null),
                        description: `Unshielded collider X${i} -> X${k} <- X${j}: X${k} is not in the separating set {${sep.join(", ")}}.`,
                        codeLineNumber: 4,
                        layout: "graph",
                        meta: { collider: [i, k, j], edgeTable: edgeTable() },
                    };
                    step += 1;
                    orientationFrames += 1;
                }
            }
        }
    }

    let changed = true;
    let ruleApplied = 0;
    while (changed) {
        changed = false;
        // R1: a -> b - c with a and c nonadjacent forces b -> c.
        for (let b = 0; b < d; b += 1) {
            for (let c = 0; c < d; c += 1) {
                if (c === b || !adjacent[b]?.[c] || arrow[b]?.[c] || arrow[c]?.[b]) {
                    continue;
                }
                const witness = Array.from({ length: d }, (_, a) => a).find(
                    (a) => a !== c && arrow[a]?.[b] && !adjacent[a]?.[c],
                );
                if (witness !== undefined && !createsCycle(b, c)) {
                    orient(b, c);
                    changed = true;
                    ruleApplied += 1;
                    if (orientationFrames < orientationCap) {
                        yield {
                            stepNumber: step,
                            entities: makeNodes(c, [b, witness]),
                            edges: makeEdges(null),
                            description: `Rule R1: X${witness} -> X${b} - X${c} with X${witness} and X${c} nonadjacent orients X${b} -> X${c}.`,
                            codeLineNumber: 5,
                            layout: "graph",
                            meta: { rule: "R1", oriented: [b, c], edgeTable: edgeTable() },
                        };
                        step += 1;
                        orientationFrames += 1;
                    }
                }
            }
        }
        // R2: a -> b -> c with a - c forces a -> c.
        for (let a = 0; a < d; a += 1) {
            for (let b = 0; b < d; b += 1) {
                if (!arrow[a]?.[b]) {
                    continue;
                }
                for (let c = 0; c < d; c += 1) {
                    if (!arrow[b]?.[c] || !adjacent[a]?.[c] || arrow[a]?.[c] || arrow[c]?.[a]) {
                        continue;
                    }
                    if (!createsCycle(a, c)) {
                        orient(a, c);
                        changed = true;
                        ruleApplied += 1;
                        if (orientationFrames < orientationCap) {
                            yield {
                                stepNumber: step,
                                entities: makeNodes(c, [a, b]),
                                edges: makeEdges(null),
                                description: `Rule R2: X${a} -> X${b} -> X${c} with X${a} - X${c} orients X${a} -> X${c}.`,
                                codeLineNumber: 5,
                                layout: "graph",
                                meta: { rule: "R2", oriented: [a, c], edgeTable: edgeTable() },
                            };
                            step += 1;
                            orientationFrames += 1;
                        }
                    }
                }
            }
        }
        // R3: a - b with a - c, a - d, c -> b, d -> b and c, d nonadjacent forces a -> b.
        for (let a = 0; a < d; a += 1) {
            for (let b = 0; b < d; b += 1) {
                if (!adjacent[a]?.[b] || arrow[a]?.[b] || arrow[b]?.[a]) {
                    continue;
                }
                const parents = Array.from({ length: d }, (_, k) => k).filter(
                    (k) => k !== a && adjacent[a]?.[k] && arrow[k]?.[b],
                );
                const witness = parents.find((c) =>
                    parents.some((other) => other !== c && !adjacent[c]?.[other]),
                );
                if (witness !== undefined && !createsCycle(a, b)) {
                    orient(a, b);
                    changed = true;
                    ruleApplied += 1;
                    if (orientationFrames < orientationCap) {
                        yield {
                            stepNumber: step,
                            entities: makeNodes(b, [a, witness]),
                            edges: makeEdges(null),
                            description: `Rule R3: X${a} - X${b} with two nonadjacent parents of X${b} in X${a}'s neighborhood orients X${a} -> X${b}.`,
                            codeLineNumber: 5,
                            layout: "graph",
                            meta: { rule: "R3", oriented: [a, b], edgeTable: edgeTable() },
                        };
                        step += 1;
                        orientationFrames += 1;
                    }
                }
            }
        }
    }

    if (ruleApplied === 0) {
        yield {
            stepNumber: step,
            entities: makeNodes(-1, []),
            edges: makeEdges(null),
            description:
                "Orientation rules checked to a fixed point: no further edge can be oriented.",
            codeLineNumber: 5,
            layout: "graph",
            meta: { rule: "none", ruleApplied, edgeTable: edgeTable() },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(-1, []),
        edges: makeEdges(null),
        description: `Stable partially directed graph after ${ruleApplied} orientation rule(s).`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { edgeTable: edgeTable(), ruleApplied, separatingSets: sepsetTable() },
    };
    step += 1;
    const directed = edgeTable().filter((row) => row[2] !== 0);
    yield {
        stepNumber: step,
        entities: makeNodes(-1, []),
        edges: makeEdges(null),
        description: `Done: skeleton with ${edgeTable().length} edges and ${directed.length} oriented edge(s).`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            edgeTable: edgeTable(),
            directed,
            undirected: edgeTable().filter((row) => row[2] === 0),
            separatingSets: sepsetTable(),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Correlation alone cannot tell a cause from its effect, but it can tell which pairs of variables are directly related once everything else is conditioned out. PC exploits that: if two variables become independent after conditioning on some set, no edge is needed between them. The remaining skeleton, together with the sets that separated each missing edge, often forces some edges to point one way, because a node that is not in the separating set becomes a collider. Orientation rules then propagate those forced directions.",
        invariants: [
            "An edge is removed only after a conditional independence test accepts independence.",
            "Every recorded separating set makes its pair conditionally independent.",
            "No orientation creates a directed cycle, and undirected edges never have both arrows.",
        ],
        correctness:
            "Under faithfulness, two variables are adjacent in the true graph exactly when no set separates them, so the skeleton phase removes exactly the non-adjacent pairs provided every relevant conditioning set is examined up to the maximum size. For an unshielded triple i - k - j, the middle node is a collider precisely when it is absent from the separating set of i and j, which justifies the collider rule. Meek's rules are sound transformations that hold in every DAG of the equivalence class, so applying them cannot introduce an edge or an orientation absent from every member, and iterating to a fixed point yields the CPDAG.",
        complexityRationale:
            "For each ordered pair the algorithm may enumerate all subsets of its neighbors up to the conditioning limit, which is exponential in the number of variables in the worst case. The correlation matrix and adjacency structures are quadratic, and each partial correlation costs a small recursion over the conditioning set.",
        uses: [
            "Causal discovery from observational biomedical data",
            "Building feature dependency graphs before modeling",
            "Sensitivity analysis of assumed causal structures",
        ],
        references: [
            "Spirtes, Glymour, and Scheines, Causation, Prediction, and Search, MIT Press, 2000",
            "Meek, Causal Inference and Causal Explanation with Background Knowledge, UAI 1995",
            "Kalisch and Buhlmann, Estimating High-Dimensional Directed Acyclic Graphs with the PC-Algorithm, JMLR 2007",
        ],
        workedExample:
            "With X0 and X1 independent causes of X2 and X2 feeding X3, the tests first keep X0 - X2 and X1 - X2 but remove X0 - X1 at the empty conditioning set. Testing X0 and X1 given X2 also leaves them independent, so X2 is not in their separating set and both edges into X2 are oriented, giving X0 -> X2 <- X1 with X2 - X3 still undirected.",
    },
    id: "pc-algorithm-causal-discovery",
    name: "PC Algorithm for Causal Discovery",
    category: "ml-ai",
    complexity: { time: "O(d^2 * 2^d)", space: "O(d^2)" },
    defaultInput: {
        data: [
            [0.537, -0.469, -0.771],
            [-0.633, 0.739, -0.344],
            [0.398, 1.073, 1.657],
            [-0.187, 0.067, -0.448],
            [-0.418, -0.083, 0.401],
            [0.318, -0.531, 0.571],
            [0.319, -0.33, -0.873],
            [-0.247, 0.339, 0.717],
            [0.785, 0.359, 1.754],
            [0.221, -0.049, -0.197],
            [0.223, 0.33, 1.058],
            [-0.838, -0.015, -1.53],
            [0.726, -0.271, -0.194],
            [0.266, 0.708, 0.499],
            [0.307, 0.132, -0.093],
            [0.278, 0.106, 0.031],
            [0.35, 0.167, 0.655],
            [-0.087, 0.105, -0.721],
            [-0.241, 0.133, -1.088],
            [-0.022, 0.606, 0.922],
            [-0.207, -1.012, -1.165],
            [-0.223, -0.214, -0.289],
            [0.074, 1.027, 0.99],
            [0.15, -0.147, 0.465],
            [0.009, -0.145, 0.105],
            [0.1, 0.353, 0.325],
            [0.244, 0.191, -0.033],
            [0.379, -0.357, -0.367],
            [0.604, 0.294, 0.145],
            [0.242, -0.672, -0.372],
            [0.413, -0.354, -0.21],
            [-0.527, -0.247, 0.094],
            [-0.333, -0.096, -0.092],
            [-0.005, 0.053, -0.261],
            [-0.771, 0.663, -0.843],
            [0.189, 0.406, 1.013],
        ],
        alpha: 0.05,
        maxCondSet: 1,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "standardize the variables and compute their correlations",
        "start from the complete undirected graph",
        "test each adjacent pair for conditional independence given l neighbors",
        "remove the edge and record the separating set when independent",
        "orient forks where the middle node is absent from the separating set",
        "apply the orientation rules until nothing changes",
        "record the resulting partially directed graph",
        "done: report the skeleton and the oriented edges",
    ],
};

export default module;
