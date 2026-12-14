/**
 * k2-structure-learning.ts - K2 Bayesian Network Structure Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * K2 learns a directed acyclic graph from discrete data given a node ordering.
 * For each variable in turn it considers only earlier variables as possible
 * parents and greedily adds the parent that most improves the Bayesian Dirichlet
 * equivalent (BDeu) score, stopping when no addition helps. The score rewards
 * parent sets whose conditional counts are sharply concentrated, with a prior
 * that penalizes large parent sets.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2 * N * r) score evaluations, each O(N * r) with V variables
 *   Space: O(V^2) for the structure and O(N V) for the data
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Every variable is a node in the graph layout.
 *   - Accepted parent edges are drawn directed from parent to child.
 *   - The variable being processed is yellow; finished ones are green.
 *   - meta carries the candidate, the scores, and the running DAG.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Dataset {
    rows: number[][];
    cardinalities: number[];
    order: number[];
    alpha: number;
}

/** Log gamma via the Lanczos approximation. */
function logGamma(z: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091,
        -1.231739572450155, 0.001208650973866179, -0.000005395239384953,
    ];
    let y = z;
    let series = 1.000000000190015;
    for (const coefficient of coefficients) {
        y += 1;
        series += coefficient / y;
    }
    const t = z + 5.5;
    return -t + (z + 0.5) * Math.log(t) + Math.log((2.5066282746310005 * series) / z);
}

/**
 * BDeu score of one node given an ordered parent list. Parent configurations
 * are indexed by mixed-radix strides, and every cell contributes a
 * log-Gamma marginal likelihood term.
 */
function bdeuScore(data: Dataset, node: number, parents: number[]): number {
    const r = Math.max(1, data.cardinalities[node] ?? 2);
    const q = parents.reduce((product, parent) => product * Math.max(1, data.cardinalities[parent] ?? 2), 1);
    const strides: number[] = new Array(parents.length).fill(1);
    let stride = 1;
    for (let i = parents.length - 1; i >= 0; i -= 1) {
        strides[i] = stride;
        stride *= Math.max(1, data.cardinalities[parents[i]!] ?? 2);
    }
    const counts: number[][] = Array.from({ length: q }, () => new Array<number>(r).fill(0));
    for (const row of data.rows) {
        let config = 0;
        for (let i = 0; i < parents.length; i += 1) {
            config += Math.max(0, row[parents[i]!] ?? 0) * strides[i]!;
        }
        if (config < 0 || config >= q) {
            continue;
        }
        const value = Math.min(r - 1, Math.max(0, row[node] ?? 0));
        counts[config]![value] += 1;
    }
    const alphaQ = data.alpha / q;
    const alphaJk = data.alpha / (q * r);
    let score = 0;
    for (let j = 0; j < q; j += 1) {
        const cells = counts[j]!;
        const total = cells.reduce((sum, value) => sum + value, 0);
        score += logGamma(alphaQ) - logGamma(alphaQ + total);
        for (let k = 0; k < r; k += 1) {
            score += logGamma(alphaJk + cells[k]!) - logGamma(alphaJk);
        }
    }
    return score;
}

/** Nodes for every variable plus the accepted directed edges. */
function makeGraph(
    variableCount: number,
    parentSets: number[][],
    current: number,
    candidateParent: number,
    acceptedEdges: number,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = Array.from({ length: variableCount }, (_unused, index) => {
        let state: EntityState = "idle";
        if (index === current) {
            state = "comparing";
        } else if (index === candidateParent) {
            state = "highlight";
        } else if (index < current) {
            state = "visited";
        }
        const parents = parentSets[index] ?? [];
        return {
            id: `var-${index}`,
            type: "node",
            label: `X${index}${parents.length > 0 ? ` | ${parents.map((p) => `X${p}`).join(",")}` : ""}`,
            value: parents.length,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, parentCount: parents.length },
        };
    });
    const edges: VisualEdge[] = [];
    let drawn = 0;
    for (let child = 0; child < parentSets.length; child += 1) {
        for (const parent of parentSets[child] ?? []) {
            if (drawn >= acceptedEdges) {
                continue;
            }
            edges.push({
                id: `edge-${parent}-${child}`,
                sourceId: `var-${parent}`,
                targetId: `var-${child}`,
                label: "",
                state: "sorted",
                directed: true,
            });
            drawn += 1;
        }
    }
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rows?: number[][]; order?: number[]; alpha?: number } | null) ?? {};
    const fallback: number[][] = [
        [0, 0, 0, 0], [0, 0, 1, 1], [0, 0, 0, 0], [1, 1, 1, 0], [1, 1, 1, 1],
        [0, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 0], [0, 0, 0, 1], [0, 0, 0, 0],
        [0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 1, 1], [0, 1, 1, 0], [1, 1, 1, 1],
        [1, 1, 0, 0], [1, 1, 1, 1], [1, 1, 1, 0], [0, 0, 1, 1], [1, 1, 1, 1],
    ];
    const cleanedRows = Array.isArray(task.rows)
        ? task.rows
            .map((row) => (Array.isArray(row) ? row.map((value) => Math.max(0, Math.floor(Number(value)))).filter((value) => Number.isFinite(value)) : []))
            .filter((row) => row.length > 0)
        : [];
    const rows = cleanedRows.length > 0 ? cleanedRows : fallback;
    const variableCount = Math.max(...rows.map((row) => row.length));
    const normalizedRows = rows.map((row) =>
        Array.from({ length: variableCount }, (_unused, index) => Math.max(0, Math.floor(row[index] ?? 0))),
    );
    const cardinalities = Array.from({ length: variableCount }, (_unused, index) =>
        Math.max(2, ...normalizedRows.map((row) => (row[index] ?? 0) + 1)),
    );
    const requestedOrder = Array.isArray(task.order)
        ? task.order
            .map((value) => Math.floor(Number(value)))
            .filter((value) => Number.isInteger(value) && value >= 0 && value < variableCount)
        : [];
    const uniqueOrder: number[] = [];
    for (const value of requestedOrder) {
        if (!uniqueOrder.includes(value)) {
            uniqueOrder.push(value);
        }
    }
    for (let index = 0; index < variableCount; index += 1) {
        if (!uniqueOrder.includes(index)) {
            uniqueOrder.push(index);
        }
    }
    const alpha = typeof task.alpha === "number" && task.alpha > 0 ? task.alpha : 1;
    const data: Dataset = { rows: normalizedRows, cardinalities, order: uniqueOrder, alpha };

    const parentSets: number[][] = Array.from({ length: variableCount }, () => []);
    const localScores: number[] = new Array<number>(variableCount).fill(0);
    let totalScore = 0;
    let acceptedEdges = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeGraph(variableCount, parentSets, -1, -1, 0).entities,
        edges: [],
        description: `K2 on ${normalizedRows.length} rows and ${variableCount} variables in order ${uniqueOrder.map((v) => `X${v}`).join(" < ")}; prior sample size ${alpha}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { variableCount, rowCount: normalizedRows.length, order: uniqueOrder, alpha, totalScore: 0, localScores: [] },
    };
    step += 1;

    for (let position = 0; position < uniqueOrder.length; position += 1) {
        const node = uniqueOrder[position]!;
        const predecessors = uniqueOrder.slice(0, position);
        let parents: number[] = [];
        let currentScore = bdeuScore(data, node, parents);

        yield {
            stepNumber: step,
            entities: makeGraph(variableCount, parentSets, node, -1, acceptedEdges).entities,
            edges: makeGraph(variableCount, parentSets, node, -1, acceptedEdges).edges,
            description: `Node X${node}: start with an empty parent set, score ${currentScore.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { node, parents: [], currentScore, totalScore },
        };
        step += 1;

        let improved = true;
        while (improved) {
            improved = false;
            let bestParent = -1;
            let bestScore = currentScore;
            for (const candidate of predecessors) {
                if (parents.includes(candidate)) {
                    continue;
                }
                const score = bdeuScore(data, node, [...parents, candidate]);
                const graph = makeGraph(variableCount, parentSets, node, candidate, acceptedEdges);
                yield {
                    stepNumber: step,
                    entities: graph.entities,
                    edges: graph.edges,
                    description: `X${node}: adding parent X${candidate} scores ${score.toFixed(4)} versus ${currentScore.toFixed(4)}.`,
                    codeLineNumber: 2,
                    layout: "graph",
                    meta: { node, candidate, candidateScore: score, parents: parents.slice(), currentScore, totalScore },
                };
                step += 1;
                if (score > bestScore + 1e-9) {
                    bestScore = score;
                    bestParent = candidate;
                }
            }
            if (bestParent >= 0) {
                parents = [...parents, bestParent].sort((a, b) => a - b);
                currentScore = bestScore;
                improved = true;
            }
        }

        parentSets[node] = parents;
        localScores[node] = currentScore;
        totalScore = localScores.reduce((sum, value) => sum + value, 0);

        const chosen = makeGraph(variableCount, parentSets, node, -1, acceptedEdges);
        yield {
            stepNumber: step,
            entities: chosen.entities,
            edges: chosen.edges,
            description: parents.length > 0
                ? `X${node}: the best parent set is {${parents.map((p) => `X${p}`).join(", ")}} with score ${currentScore.toFixed(4)}.`
                : `X${node}: no parent improves the score, so it stays a root with score ${currentScore.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { node, parents: parents.slice(), currentScore, totalScore },
        };
        step += 1;

        acceptedEdges += parents.length;
        const drawn = makeGraph(variableCount, parentSets, node, -1, acceptedEdges);
        yield {
            stepNumber: step,
            entities: drawn.entities,
            edges: drawn.edges,
            description: `Draw ${parents.length} directed edge(s) into X${node}; ${acceptedEdges} edge(s) so far.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { node, parents: parents.slice(), currentScore, totalScore, edgeCount: acceptedEdges },
        };
        step += 1;
    }

    const finalGraph = makeGraph(variableCount, parentSets, -1, -1, acceptedEdges);
    yield {
        stepNumber: step,
        entities: finalGraph.entities,
        edges: finalGraph.edges,
        description: `Done: ${acceptedEdges} edge(s) and a total BDeu score of ${totalScore.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { totalScore, localScores: localScores.slice(), parentSets: parentSets.map((parents) => parents.slice()), edgeCount: acceptedEdges, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A parent is worth keeping when knowing its value makes the child much more predictable. K2 walks the variables in a fixed order, tries adding each earlier variable as a parent, and keeps the addition that raises the score most, repeating until nothing helps. The Bayesian score automatically punishes parents that add complexity without sharpening the predictions.",
        invariants: [
            "Every parent of a variable appears earlier in the ordering, so the graph is acyclic by construction.",
            "Each accepted addition strictly increases that variable's local score.",
            "The total score is the sum of the per-variable local scores.",
        ],
        correctness:
            "The BDeu score is the marginal likelihood of the child's conditional distribution under a Dirichlet prior, so a higher score means the data are more probable under the corresponding parent set. Greedy hill climbing only accepts strict improvements and the number of possible parent sets is finite, hence it terminates. Because candidates are restricted to predecessors, every edge points forward in the order and the result is always a DAG.",
        complexityRationale:
            "A single score evaluation scans the rows once and touches r cells per parent configuration, costing O(N r) with q configurations. Each variable evaluates at most O(V) candidate additions per accepted parent, and there are V variables, giving O(V^2) evaluations and O(V^2 N r) time. Counts are freed after each evaluation, so space is dominated by the data.",
        uses: [
            "Learning causal or diagnostic networks from small tabular datasets",
            "Building interpretable probabilistic models for decision support",
            "A teaching example of score-based structure learning",
        ],
        references: [
            "Cooper and Herskovits, A Bayesian Method for the Induction of Probabilistic Networks from Data, Machine Learning, 1992",
            "Heckerman, Geiger, and Chickering, Learning Bayesian Networks: The Combination of Knowledge and Statistical Data, Machine Learning, 1995",
        ],
        workedExample:
            "In a chain of four binary variables where each is a noisy copy of the previous one, X1 starts as a root. For X2 the only candidate X1 sharply raises the score, so it is kept. X3 prefers X2 over X1, and X4 prefers X3, recovering the chain as a DAG.",
    },
    id: "k2-structure-learning",
    name: "K2 Structure Learning",
    category: "ml-ai",
    complexity: { time: "O(V^2 N r)", space: "O(N V + V^2)" },
    defaultInput: {
        rows: [
            [0, 0, 0, 0], [0, 0, 1, 1], [0, 0, 0, 0], [1, 1, 1, 0], [1, 1, 1, 1],
            [0, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 0], [0, 0, 0, 1], [0, 0, 0, 0],
            [0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 1, 1], [0, 1, 1, 0], [1, 1, 1, 1],
            [1, 1, 0, 0], [1, 1, 1, 1], [1, 1, 1, 0], [0, 0, 1, 1], [1, 1, 1, 1],
        ],
        order: [0, 1, 2, 3],
        alpha: 1,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the data, the variable ordering, and the prior equivalent sample size",
        "for each variable in order, start with an empty parent set",
        "score every candidate parent set by its marginal likelihood",
        "add the parent that most improves the score until none does",
        "draw a directed edge from each chosen parent",
        "done: report the learned structure and its total score",
    ],
};

export default module;
