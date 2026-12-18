/**
 * phylo-hmm.ts - Phylogenetic Hidden Markov Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A phylo-HMM models an aligned set of sequences with two layers:
 *
 *   - along the alignment, a hidden Markov chain of "rate" states;
 *   - down the phylogenetic tree, a substitution process whose speed is
 *     scaled by the current hidden state.
 *
 * For a column c and hidden state s the phylogenetic likelihood L[c][s] is the
 * Felsenstein pruning probability of the observed column under branch lengths
 * multiplied by rate[s]. The HMM forward pass then chains columns together:
 *
 *   alpha[0][s] = start[s] * L[0][s]
 *   alpha[c][s] = (sum over p of alpha[c-1][p] * A[p][s]) * L[c][s]
 *   likelihood  = sum over s of alpha[T-1][s]
 *
 * This is the standard phylo-HMM used for gene finding, conserved-element
 * detection, and alignment annotation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * S * N * K^2)
 *   Space: O(T * S + N * K)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are alignment columns; each state owns two columns, L and alpha.
 *   - The column being pruned is YELLOW (comparing).
 *   - The previous column of the forward pass is BLUE (active).
 *   - The final likelihood cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Zero branch length copies the parent state exactly.
 *   - With one rate state the model reduces to a single Felsenstein pass.
 *   - With a star tree the column likelihood is a plain emission product.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    sequences?: string[];
    parent?: number[];
    branch?: number[];
    states?: string[];
    start?: number[];
    transition?: number[][];
    rate?: number[];
    alphabet?: string[];
    mutation?: number;
}

/** Postorder node list. */
function postorder(children: number[][], root: number): number[] {
    const out: number[] = [];
    const walked = new Set<number>();
    const visit = (node: number): void => {
        if (walked.has(node) || node < 0 || node >= children.length) return;
        walked.add(node);
        for (const child of children[node] ?? []) {
            visit(child);
        }
        out.push(node);
    };
    visit(root);
    return out;
}

/** Jukes-Cantor substitution probability for a branch of length t. */
function substitution(a: number, b: number, t: number, k: number, mutation: number): number {
    if (t <= 0) {
        return a === b ? 1 : 0;
    }
    const same = 1 / k + (1 - 1 / k) * Math.exp((-mutation * t * k) / (k - 1));
    return a === b ? same : (1 - same) / (k - 1);
}

function fmt(value: number): string {
    return value.toFixed(6);
}

/** Build the column-by-state display: column header, L and alpha per state. */
function makeEntities(
    states: string[],
    likelihood: number[][],
    alpha: number[][],
    marks: Map<string, EntityState>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const cell = (
        id: string,
        row: number,
        col: number,
        text: string,
        value: number | string,
        kind: string,
    ): VisualEntity => ({
        id,
        type: "cell",
        label: text,
        value,
        state: marks.get(id) ?? (typeof value === "number" && value > 0 ? "visited" : "unvisited"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col, kind },
    });

    entities.push(cell("head-corner", 0, 0, "col", "col", "header"));
    states.forEach((state, s) => {
        entities.push(cell(`head-l-${s}`, 0, 1 + 2 * s, `L:${state}`, `L:${state}`, "header"));
        entities.push(cell(`head-a-${s}`, 0, 2 + 2 * s, `a:${state}`, `a:${state}`, "header"));
    });
    for (let c = 0; c < likelihood.length; c += 1) {
        entities.push(cell(`col-${c}`, c + 1, 0, String(c), c, "column"));
        for (let s = 0; s < states.length; s += 1) {
            const l = likelihood[c]?.[s] ?? 0;
            const a = alpha[c]?.[s] ?? 0;
            entities.push(cell(`l-${c}-${s}`, c + 1, 1 + 2 * s, fmt(l), l, "likelihood"));
            entities.push(cell(`a-${c}-${s}`, c + 1, 2 + 2 * s, fmt(a), a, "alpha"));
        }
    }
    return entities;
}

/**
 * The phylo-HMM generator.
 *
 * @param input `{ sequences, parent, branch, states, start, transition, rate, alphabet, mutation }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const sequences = (Array.isArray(task.sequences) ? task.sequences : ["ACGT", "ACGA", "AGGT"])
        .slice(0, 10)
        .map((s) => String(s).toUpperCase().slice(0, 20));
    const parent = (Array.isArray(task.parent) ? task.parent : [3, 3, 4, 4, -1]).slice(0, 20);
    const branch = task.branch ?? [0.1, 0.2, 0.15, 0.3, 0];
    const states = (Array.isArray(task.states) ? task.states : ["slow", "fast"]).slice(0, 6);
    const start = task.start ?? [0.5, 0.5];
    const transition = task.transition ?? [
        [0.9, 0.1],
        [0.2, 0.8],
    ];
    const rate = task.rate ?? [1, 2.5];
    const alphabet = (Array.isArray(task.alphabet) ? task.alphabet : ["A", "C", "G", "T"]).slice(
        0,
        8,
    );
    const mutation = task.mutation ?? 1;

    const leaves = sequences.length;
    const nodeCount = parent.length;
    const columns = sequences.length === 0 ? 0 : Math.min(...sequences.map((s) => s.length));
    const stateCount = states.length;
    const k = alphabet.length;

    const children: number[][] = parent.map(() => []);
    for (let node = 0; node < nodeCount; node += 1) {
        const p = parent[node];
        if (p !== undefined && p >= 0 && children[p]) {
            children[p].push(node);
        }
    }
    const root = parent.findIndex((p) => p < 0);
    const order = postorder(children, root < 0 ? 0 : root);

    const likelihood: number[][] = Array.from({ length: columns }, () =>
        new Array<number>(stateCount).fill(0),
    );
    const alpha: number[][] = Array.from({ length: columns }, () =>
        new Array<number>(stateCount).fill(0),
    );

    let step = 0;
    const frame = (
        codeLine: number,
        description: string,
        marks: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(states, likelihood, alpha, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { columns, states: stateCount, leaves, ...meta },
    });

    yield frame(
        0,
        `Phylo-HMM over ${columns} columns, ${stateCount} rate states, and ${leaves} leaves.`,
    );
    yield frame(
        1,
        "alpha[c][s] will hold the joint probability of columns 0..c with hidden state s at column c.",
        new Map(),
        { root },
    );

    if (columns === 0) {
        yield frame(7, "Answer: the empty alignment has likelihood 1.", new Map(), {
            likelihood: 1,
        });
        return;
    }

    for (let c = 0; c < columns; c += 1) {
        yield frame(
            2,
            `Column ${c}: initialize each leaf vector with its observed base.`,
            new Map(states.map((_, s) => [`head-l-${s}`, "active"] as [string, EntityState])),
            { column: c },
        );

        for (let s = 0; s < stateCount; s += 1) {
            const scale = rate[s] ?? 1;
            const vectors: number[][] = Array.from({ length: nodeCount }, () =>
                new Array<number>(k).fill(0),
            );
            for (const node of order) {
                if (node < leaves) {
                    const observed = sequences[node]?.[c] ?? "";
                    for (let base = 0; base < k; base += 1) {
                        vectors[node]![base] = alphabet[base] === observed ? 1 : 0;
                    }
                } else {
                    for (let base = 0; base < k; base += 1) {
                        let product = 1;
                        for (const child of children[node] ?? []) {
                            let sum = 0;
                            for (let childBase = 0; childBase < k; childBase += 1) {
                                const t = (branch[child] ?? 0) * scale;
                                sum +=
                                    substitution(base, childBase, t, k, mutation) *
                                    (vectors[child]?.[childBase] ?? 0);
                            }
                            product *= sum;
                        }
                        vectors[node]![base] = product;
                    }
                    yield frame(
                        3,
                        `State ${states[s]}: prune node ${node} upward with branch scale ${scale}.`,
                        new Map([[`l-${c}-${s}`, "comparing"]]),
                        { column: c, state: s, node },
                    );
                }
            }

            let like = 0;
            for (let base = 0; base < k; base += 1) {
                like += (1 / k) * (vectors[root]?.[base] ?? 0);
            }
            likelihood[c]![s] = like;
            yield frame(
                4,
                `L[${c}][${s}] = ${fmt(like)} after summing the root vector with a uniform prior.`,
                new Map([[`l-${c}-${s}`, "highlight"]]),
                { column: c, state: s, likelihood: like },
            );
        }

        for (let s = 0; s < stateCount; s += 1) {
            let previous = start[s] ?? 0;
            if (c > 0) {
                previous = 0;
                for (let p = 0; p < stateCount; p += 1) {
                    previous += (alpha[c - 1]?.[p] ?? 0) * (transition[p]?.[s] ?? 0);
                }
            }
            alpha[c]![s] = previous * (likelihood[c]?.[s] ?? 0);
            yield frame(
                c === 0 ? 6 : 5,
                c === 0
                    ? `First column: alpha[0][${s}] = start ${start[s]} * L = ${fmt(alpha[c]![s] ?? 0)}.`
                    : `Forward: alpha[${c}][${s}] = sum over p of alpha[${c - 1}][p] * A[p][${s}] times L.`,
                new Map([
                    [`a-${c}-${s}`, "comparing"],
                    ...(c > 0 ? ([[`a-${c - 1}-${s}`, "active"]] as [string, EntityState][]) : []),
                ]),
                { column: c, state: s, alpha: alpha[c]?.[s] ?? 0 },
            );
        }
    }

    const total = (alpha[columns - 1] ?? []).reduce((sum, value) => sum + value, 0);
    yield frame(
        7,
        `Answer: likelihood of the alignment is ${fmt(total)}.`,
        new Map(
            Array.from(
                { length: stateCount },
                (_, s) => [`a-${columns - 1}-${s}`, "sorted"] as [string, EntityState],
            ),
        ),
        { likelihood: total },
    );
}

const module: AlgorithmModule = {
    id: "phylo-hmm",
    name: "Phylo-HMM",
    category: "dynamic-programming",
    complexity: { time: "O(T·S·N·K²)", space: "O(T·S + N·K)" },
    defaultInput: {
        sequences: ["ACGT", "ACGA", "AGGT"],
        parent: [3, 3, 4, 4, -1],
        branch: [0.1, 0.2, 0.15, 0.3, 0],
        states: ["slow", "fast"],
        start: [0.5, 0.5],
        transition: [
            [0.9, 0.1],
            [0.2, 0.8],
        ],
        rate: [1, 2.5],
        alphabet: ["A", "C", "G", "T"],
        mutation: 1,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up start weights pi, transition A, rate scales, and the tree with branch lengths",
        "alpha[c][s] is the joint probability of columns 0..c and hidden state s at column c",
        "for each column c and state s: initialize leaf vectors with the observed bases",
        "prune up the tree: node vector <- product over children of P(child | parent) times child vector",
        "column likelihood L[c][s] <- sum over root states of root prior times root vector",
        "forward: alpha[c][s] <- (sum over p of alpha[c-1][p] * A[p][s]) * L[c][s]",
        "for the first column use pi[s] instead of the previous alpha; process columns left to right",
        "answer <- sum over s of alpha[T-1][s], the likelihood of the alignment",
    ],
    education: {
        intuition:
            "Related species share ancestry, so the same alignment column is not independent evidence in each sequence. A phylo-HMM first explains a column with a tree: characters change along branches according to a substitution model, and pruning sums over every unknown ancestral character. It then lets a hidden chain along the alignment choose among rate regimes, so conserved columns can use a slow state and variable columns a fast state. The forward pass multiplies the tree likelihood of each column by the HMM transition that reaches its state.",
        invariants: [
            "L[c][s] is the probability of column c observed at the leaves, given rate scale s and uniform root prior.",
            "alpha[c][s] is the joint probability of the first c+1 columns and state s at column c.",
            "Leaf vectors are one-hot indicators of the observed base.",
            "A branch of length zero copies the parent base exactly.",
        ],
        correctness:
            "Felsenstein pruning is exact because the conditional likelihood of a subtree given its root character factorizes over children, and summing the product over the root character with a uniform prior integrates out every ancestral state. The HMM forward recurrence is exact because a path ending in state s at column c either starts there (first column) or extends a path ending in some state p at column c-1, and the column observations are conditionally independent given the states. Summing over final states therefore gives the exact likelihood of the alignment under the model.",
        complexityRationale:
            "There are T columns, S hidden states, N tree nodes, and K alphabet symbols. Pruning one column costs O(N*K^2) per state because each edge evaluates a K by K transition. The HMM update adds O(S^2) per column. The tables L and alpha hold T*S values, and pruning needs N*K working values.",
        uses: [
            "Gene finding and conserved-element detection in alignments",
            "Annotating multiple sequence alignments with structure classes",
            "Comparative genomics across related species",
            "Detecting recombination or rate shifts along a genome",
        ],
        references: [
            "Felsenstein, J., 'Evolutionary trees from DNA sequences: a maximum likelihood approach', Journal of Molecular Evolution 17, 1981",
            "Siepel, A. and Haussler, D., 'Combining phylogenetic and hidden Markov models in biosequence analysis', Journal of Computational Biology 11(2-3), 2004",
            "Yang, Z., Molecular Evolution: A Statistical Approach, Oxford University Press, 2014",
        ],
        workedExample:
            "For three leaves and one column with bases A, A, G, the tree first sets each leaf vector to a one-hot indicator. An internal node multiplies the transition-weighted sums of its children, a second internal node does the same, and the root vector is averaged. Repeating this for the slow and fast rate states gives two column likelihoods. The forward pass then weights them by the start distribution, and later columns mix in the transition matrix.",
    },
};

export default module;
