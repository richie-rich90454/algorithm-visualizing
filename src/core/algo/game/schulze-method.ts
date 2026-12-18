/**
 * schulze-method.ts - Schulze Method (Beatpath Voting)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each voter ranks the candidates. Counting pairwise preferences gives a
 * directed graph whose edge d -> e has the number of voters who put d above e.
 * A path's strength is the weakest edge on it, so a candidate can beat another
 * indirectly even when it loses their head-to-head. The method computes, for
 * every pair, the strongest path between them and ranks a candidate higher
 * when its strongest path is larger than the reverse one. It is a Condorcet
 * method: a candidate who beats everyone head-to-head always wins.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m^3) for m candidates
 *   Space: O(m^2) for the pairwise and beatpath matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid shows the pairwise counts, then the strengths, then the
 *     beatpath matrix as the algorithm refines it.
 *   - The pair under consideration is yellow, finished cells are blue.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SchulzeInput {
    ballots?: number[][];
}

/** Count how often each ordered pair appears in the ballots. */
function pairwiseCounts(ballots: number[][], m: number): number[][] {
    const counts: number[][] = Array.from({ length: m }, () => new Array<number>(m).fill(0));
    for (const ballot of ballots) {
        const rank = new Array<number>(m).fill(Number.POSITIVE_INFINITY);
        ballot.forEach((candidate, position) => {
            if (candidate >= 0 && candidate < m) rank[candidate] = position;
        });
        for (let d = 0; d < m; d += 1) {
            for (let e = 0; e < m; e += 1) {
                if (
                    d !== e &&
                    rank[d] !== Number.POSITIVE_INFINITY &&
                    rank[e] !== Number.POSITIVE_INFINITY &&
                    rank[d] < rank[e]
                ) {
                    counts[d]![e] = (counts[d]?.[e] ?? 0) + 1;
                }
            }
        }
    }
    return counts;
}

/** Build the strength graph: an edge exists when d beats e head-to-head. */
function strengths(counts: number[][], m: number): number[][] {
    return Array.from({ length: m }, (_, d) =>
        Array.from({ length: m }, (_, e) =>
            d !== e && (counts[d]?.[e] ?? 0) > (counts[e]?.[d] ?? 0) ? (counts[d]?.[e] ?? 0) : 0,
        ),
    );
}

/** Order candidates by the beatpath relation, keeping ties in index order. */
function rankCandidates(paths: number[][], m: number): number[] {
    const indegree = new Array<number>(m).fill(0);
    const adjacency: number[][] = Array.from({ length: m }, () => []);
    for (let a = 0; a < m; a += 1) {
        for (let b = 0; b < m; b += 1) {
            if (a !== b && (paths[a]?.[b] ?? 0) > (paths[b]?.[a] ?? 0)) {
                adjacency[a]!.push(b);
                indegree[b] = (indegree[b] ?? 0) + 1;
            }
        }
    }
    const queue: number[] = [];
    for (let c = 0; c < m; c += 1) if ((indegree[c] ?? 0) === 0) queue.push(c);
    const order: number[] = [];
    while (queue.length > 0) {
        queue.sort((a, b) => a - b);
        const u = queue.shift() as number;
        order.push(u);
        for (const v of adjacency[u] ?? []) {
            indegree[v] = (indegree[v] ?? 0) - 1;
            if ((indegree[v] ?? 0) === 0) queue.push(v);
        }
    }
    for (let c = 0; c < m; c += 1) if (!order.includes(c)) order.push(c);
    return order;
}

function makeCells(
    matrix: number[][],
    m: number,
    row: number,
    col: number,
    kind: string,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let r = 0; r < m; r += 1) {
        for (let c = 0; c < m; c += 1) {
            const value = matrix[r]?.[c] ?? 0;
            const state: EntityState =
                r === row && c === col
                    ? "comparing"
                    : r === c
                      ? "unvisited"
                      : value > 0
                        ? "visited"
                        : "idle";
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, value, kind },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SchulzeInput | null) ?? {};
    const ballots =
        Array.isArray(task.ballots) && task.ballots.length > 0
            ? task.ballots.map((ballot) => ballot.map((v) => Math.floor(Number(v))))
            : [
                  [0, 1, 2],
                  [1, 2, 0],
                  [2, 0, 1],
                  [0, 2, 1],
              ];
    const m = Math.max(
        1,
        Math.min(
            6,
            ballots.flat().reduce((max, v) => Math.max(max, v + 1), 1),
        ),
    );
    const counts = pairwiseCounts(ballots, m);
    const graph = strengths(counts, m);
    const paths: number[][] = graph.map((row) => [...row]);
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        matrix: number[][],
        row: number,
        col: number,
        kind: string,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(matrix, m, row, col, kind),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            candidates: m,
            phase: kind,
            pairwise: counts.flat(),
            strength: graph.flat(),
            beatpath: paths.flat(),
            winners: Array.from({ length: m }, (_, c) => c).filter((c) =>
                Array.from({ length: m }, (_, x) => x).every(
                    (x) => (paths[c]?.[x] ?? 0) >= (paths[x]?.[c] ?? 0),
                ),
            ),
            ranking: rankCandidates(paths, m),
            ...extra,
        },
    });

    yield emit(
        `Set up a ${m} by ${m} matrix of pairwise victories for ${ballots.length} ballot(s).`,
        0,
        counts,
        -1,
        -1,
        "pairwise",
    );
    yield emit(
        "Walk every ballot and compare each ranked pair of candidates.",
        1,
        counts,
        -1,
        -1,
        "pairwise",
    );
    for (let d = 0; d < m; d += 1) {
        for (let e = d + 1; e < m; e += 1) {
            const de = counts[d]?.[e] ?? 0;
            const ed = counts[e]?.[d] ?? 0;
            yield emit(
                `Candidates ${d} and ${e}: ${de} voter(s) prefer ${d}, ${ed} prefer ${e}.`,
                2,
                counts,
                d,
                e,
                "pairwise",
            );
        }
    }

    for (let d = 0; d < m; d += 1) {
        for (let e = 0; e < m; e += 1) {
            if (d === e) continue;
            yield emit(
                `Strength of ${d} over ${e} is ${graph[d]?.[e] ?? 0} (winning votes only).`,
                3,
                graph,
                d,
                e,
                "strength",
            );
        }
    }

    for (let k = 0; k < m; k += 1) {
        yield emit(
            `Relax every path that passes through intermediate candidate ${k}.`,
            4,
            paths,
            k,
            k,
            "beatpath",
        );
        for (let i = 0; i < m; i += 1) {
            for (let j = 0; j < m; j += 1) {
                if (i === j) continue;
                const through = Math.min(paths[i]?.[k] ?? 0, paths[k]?.[j] ?? 0);
                if (through > (paths[i]?.[j] ?? 0)) {
                    paths[i]![j] = through;
                    yield emit(
                        `Path ${i} to ${j} through ${k} has strength ${through}, improving the direct value.`,
                        5,
                        paths,
                        i,
                        j,
                        "beatpath",
                    );
                }
            }
        }
    }

    const winners = Array.from({ length: m }, (_, c) => c).filter((c) =>
        Array.from({ length: m }, (_, x) => x).every(
            (x) => (paths[c]?.[x] ?? 0) >= (paths[x]?.[c] ?? 0),
        ),
    );
    yield emit(
        `Winner set: ${winners.length > 0 ? winners.join(", ") : "none"}.`,
        6,
        paths,
        -1,
        -1,
        "beatpath",
        {
            winners,
            ranking: rankCandidates(paths, m),
        },
    );
    yield emit(
        `Done: ranking [${rankCandidates(paths, m).join(", ")}] from the beatpath matrix.`,
        7,
        paths,
        -1,
        -1,
        "beatpath",
        {
            winners,
            ranking: rankCandidates(paths, m),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Head-to-head counts are not enough, because a cycle can make everyone lose to someone. Schulze asks a stronger question: how many voters would support the best indirect chain from d to e? The weakest link of a chain bounds its strength, so a candidate is ranked above another when its best chain is stronger than the reverse chain. That resolves cycles without discarding the pairwise information.",
        invariants: [
            "Every path strength is at most the strength of its weakest edge.",
            "Relaxation only increases entries of the beatpath matrix.",
            "If d beats e head-to-head then the reverse path is never stronger than the direct one.",
            "The beatpath comparison is transitive, so the ranking is well defined.",
        ],
        correctness:
            "The widest-path recurrence p[i][j] = max(p[i][j], min(p[i][k], p[k][j])) is the max-min version of Floyd-Warshall. After k is processed, p[i][j] is the strongest path using only intermediate vertices up to k, which is proved by induction on k. At the end p holds the strongest path between every pair. The relation d above e exactly when p[d][e] > p[e][d] is a partial order, so a topological sort produces a consistent ranking, and a candidate with no stronger incoming path is a winner.",
        complexityRationale:
            "There are m choices for the intermediate vertex and m squared ordered pairs, so the triple loop is O(m^3). The pairwise, strength, and beatpath matrices each hold m squared entries, giving O(m^2) space.",
        uses: [
            "Open-source governance and community elections",
            "Debian, Wikimedia, and Ubuntu project decisions",
            "Any ranked-choice election needing a Condorcet winner",
            "Multi-criteria comparison when head-to-head data is available",
        ],
        references: [
            "Schulze, A New Monotonic, Clone-Independent, Reversal Symmetric, and Condorcet-Consistent Election Method, 2011",
            "Schulze, The Schulze Method of Voting, arXiv:1804.02973",
            "Floyd, Algorithm 97: Shortest Path, 1962",
        ],
        workedExample:
            "Six voters rank four candidates. Candidates 0, 1, and 2 form a cycle where each beats the next 4 to 2, while candidate 3 is ranked first by three voters and beats each of them 3 to 0. Beatpath relaxation gives the cycle members strength 4 over one another, but candidate 3 has a stronger path to everyone and no incoming path, so 3 is the unique winner and the others tie.",
    },
    id: "schulze-method",
    name: "Schulze Method",
    category: "game",
    complexity: { time: "O(m^3)", space: "O(m^2)" },
    defaultInput: {
        ballots: [
            [0, 1, 2],
            [1, 2, 0],
            [2, 0, 1],
            [3, 0, 1, 2],
            [3, 1, 2, 0],
            [3, 2, 0, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the pairwise victory counts",
        "for each ballot",
        "for each pair of candidates ranked on it, credit the higher one",
        "build the directed strength graph with winning votes",
        "for each intermediate candidate k",
        "for each ordered pair i, j relax the widest path through k",
        "select candidates with no stronger incoming beatpath as winners",
        "done: report the beatpath strengths and the ranking",
    ],
};

export default module;
