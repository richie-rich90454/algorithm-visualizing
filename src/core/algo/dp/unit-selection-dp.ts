/**
 * unit-selection-dp.ts - Unit Selection (Speech Synthesis)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In concatenative speech synthesis a target sequence of phones is realized
 * by picking one recorded unit per phone from a voice database. Each choice
 * pays a target cost (how well the unit matches the phone) and each adjacent
 * pair pays a join cost (how smoothly the two recordings splice together).
 * Choosing the cheapest unit per phone independently is wrong because a cheap
 * unit may splice badly. The DP keeps, for every candidate of the current
 * phone, the cheapest total cost of any selection ending there:
 *
 *   dp[i][j] = target[i][j] + min over k of dp[i-1][k] + join[i][k][j]
 *
 * A backtrace from the cheapest final candidate recovers the chosen units.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * C^2)
 *   Space: O(n * C)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - The winning predecessor is BLUE (active).
 *   - The selected unit path is GREEN (sorted).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Candidate {
    target: number;
    join: number[];
}

interface Input {
    layers?: Candidate[][];
}

const DEFAULT_LAYERS: Candidate[][] = [
    [
        { target: 2, join: [] },
        { target: 3, join: [] },
    ],
    [
        { target: 1, join: [1, 3] },
        { target: 4, join: [2, 1] },
        { target: 2, join: [0, 2] },
    ],
    [
        { target: 3, join: [2, 1, 0] },
        { target: 1, join: [1, 0, 2] },
    ],
    [
        { target: 2, join: [0, 2] },
        { target: 2, join: [1, 1] },
    ],
];

function makeCells(dp: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < dp.length; row += 1) {
        const line = dp[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value < 0 ? "\u00b7" : String(value),
                value: value < 0 ? "unreachable" : value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function normalize(input: unknown): Candidate[][] {
    const task = (input as Input | null) ?? {};
    const layers = task.layers;
    if (!Array.isArray(layers) || layers.length === 0) return DEFAULT_LAYERS;
    return layers.slice(0, 20).map((layer) =>
        (Array.isArray(layer) ? layer : []).slice(0, 10).map((candidate) => {
            const record = (candidate as { target?: unknown; join?: unknown } | null) ?? {};
            const target = Number(record.target);
            return {
                target: Number.isFinite(target) ? target : 0,
                join: Array.isArray(record.join)
                    ? record.join.slice(0, 10).map((v) => Number(v) || 0)
                    : [],
            };
        }),
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const layers = normalize(input);
    const rows = layers.length;
    const cols = Math.max(...layers.map((layer) => layer.length));
    const dp: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
    const prev: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Unit selection over ${rows} target positions and at most ${cols} candidates each.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows, cols },
    };
    step += 1;

    const first = layers[0] ?? [];
    for (let j = 0; j < first.length; j += 1) {
        const candidate = first[j];
        if (!candidate) continue;
        dp[0][j] = candidate.target;
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map<string, EntityState>([[`0,${j}`, "comparing"]])),
            edges: [],
            description: `Position 0, candidate ${j}: target cost ${candidate.target}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows, cols, position: 0, candidate: j },
        };
        step += 1;
    }

    for (let i = 1; i < rows; i += 1) {
        const layer = layers[i] ?? [];
        const before = layers[i - 1] ?? [];
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Position ${i}: choose among ${layer.length} candidates.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows, cols, position: i },
        };
        step += 1;
        for (let j = 0; j < layer.length; j += 1) {
            const candidate = layer[j];
            if (!candidate) continue;
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${i},${j}`, "comparing"]])),
                edges: [],
                description: `Position ${i}, candidate ${j}: target cost ${candidate.target}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { rows, cols, position: i, candidate: j },
            };
            step += 1;
            let best = Number.POSITIVE_INFINITY;
            let bestK = -1;
            for (let k = 0; k < before.length; k += 1) {
                const base = dp[i - 1]?.[k] ?? -1;
                if (base < 0) continue;
                const join = candidate.join[k] ?? 0;
                const total = base + join;
                const states = new Map<string, EntityState>([
                    [`${i},${j}`, "comparing"],
                    [`${i - 1},${k}`, "active"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, states),
                    edges: [],
                    description: `Join candidate ${k} of position ${i - 1} to ${j}: ${base} + ${join} = ${total}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { rows, cols, position: i, candidate: j, predecessor: k, total },
                };
                step += 1;
                if (total < best) {
                    best = total;
                    bestK = k;
                }
            }
            if (bestK >= 0) {
                dp[i][j] = best + candidate.target;
                prev[i][j] = bestK;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([
                            [`${i},${j}`, "sorted"],
                            [`${i - 1},${bestK}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `dp[${i}][${j}] = ${best} + ${candidate.target} = ${dp[i]?.[j]} via predecessor ${bestK}.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { rows, cols, position: i, candidate: j, predecessor: bestK },
                };
                step += 1;
            }
        }
    }

    const lastRow = dp[rows - 1] ?? [];
    let end = -1;
    let answer = Number.POSITIVE_INFINITY;
    for (let j = 0; j < lastRow.length; j += 1) {
        const value = lastRow[j] ?? -1;
        if (value >= 0 && value < answer) {
            answer = value;
            end = j;
        }
    }
    const path: number[] = [];
    let row = rows - 1;
    let col = end;
    while (row >= 0 && col >= 0) {
        path.unshift(col);
        col = prev[row]?.[col] ?? -1;
        row -= 1;
    }
    const states = new Map<string, EntityState>();
    for (let r = 0; r < rows; r += 1) {
        const c = path[r];
        if (c !== undefined) states.set(`${r},${c}`, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeCells(dp, states),
        edges: [],
        description: `Best unit sequence ${path.join(" \u2192 ")} with total cost ${answer}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { rows, cols, bestCost: answer, path },
    };
}

const module: AlgorithmModule = {
    id: "unit-selection-dp",
    name: "Unit Selection (Speech Synthesis)",
    category: "dynamic-programming",
    complexity: { time: "O(n\u00b7C\u00b2)", space: "O(n\u00b7C)" },
    defaultInput: { layers: DEFAULT_LAYERS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up a cost table with one row per target position",
        "initialize dp[0][j] <- target cost of candidate j",
        "for each later position i from 1 to n-1",
        "for each candidate j at position i",
        "dp[i][j] <- target[i][j] + min over k of dp[i-1][k] + join[i][k][j]",
        "remember the predecessor k that achieved the minimum",
        "answer <- min over j of dp[n-1][j], then backtrack the chosen units",
    ],
    education: {
        intuition:
            "Picking the best-sounding unit for each phone independently ignores how neighboring recordings splice together. The DP treats the choice as a shortest path through a layered graph: every candidate is a node, joins are edges, and the cheapest path from the first position to the last is the best whole utterance. Each layer only needs the cheapest cost per candidate of the previous layer, which is optimal substructure.",
        invariants: [
            "dp[i][j] is the minimum total cost of any unit sequence ending at candidate j of position i.",
            "Every dp[i][j] includes exactly one target cost for each position up to i.",
            "The predecessor table stores the candidate that achieved each minimum.",
        ],
        correctness:
            "Any optimal sequence ending at candidate j of position i has some predecessor k at position i-1. Its prefix cost is at least dp[i-1][k], and replacing the prefix with the optimal one can only lower the total, so the recurrence examines an optimal prefix. Taking the minimum over all k therefore yields the optimum for (i, j). Induction over positions proves every entry, and choosing the best final entry plus the stored predecessors reconstructs an optimal sequence.",
        complexityRationale:
            "There are n positions with at most C candidates each, and each cell scans C predecessors, giving O(n*C^2) time. The cost and predecessor tables hold n*C entries, so space is O(n*C).",
        uses: [
            "Concatenative text-to-speech synthesis",
            "Voice and prosody unit selection in speech systems",
            "Any layered shortest-path problem with pairwise transition costs",
        ],
        references: [
            "Hunt and Black, Unit selection in a concatenative speech synthesis system using a large speech database, ICASSP 1996",
            "Taylor, Text-to-Speech Synthesis, Cambridge University Press, 2009",
        ],
        workedExample:
            "With four positions and the default costs, the DP fills each layer from left to right. The cheapest complete sequence is candidate 0 -> 2 -> 0 -> 0 with total cost 2 + (2+0) + (3+0) + (2+0) = 9; a cheaper-looking candidate at position 1 is rejected because its join into the next position is expensive.",
    },
};

export default module;
