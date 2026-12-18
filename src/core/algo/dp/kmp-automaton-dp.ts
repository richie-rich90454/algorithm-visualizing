/**
 * kmp-automaton-dp.ts – Automaton DP: counting strings that avoid a pattern
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Count the strings of a given length over an alphabet that contain a fixed
 * pattern nowhere as a substring. The pattern defines a KMP automaton whose
 * states 0..m are the length of the longest matched prefix. For each state and
 * character the failure links give the next state, and reaching state m means
 * the pattern appeared and the string is discarded.
 *
 *   ways[0][0] = 1
 *   ways[l+1][next(q, c)] += ways[l][q]   for every allowed transition.
 *
 * The answer is the sum of ways[L][q] over non-final states q.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L · m · |alphabet|)
 *   Space: O(L · m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state cell being expanded is YELLOW (comparing).
 *   - The destination state is PINK (highlight).
 *   - Counted states are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Unlike regex matching DP, the pattern is compiled once into states.
 *   - Rejecting state m prunes exactly the strings that first match there.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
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

/** Build the KMP failure function for a pattern. */
function failure(pattern: string): number[] {
    const m = pattern.length;
    const fail = new Array<number>(m + 1).fill(0);
    let k = 0;
    for (let i = 1; i < m; i += 1) {
        while (k > 0 && pattern[i] !== pattern[k]) {
            k = fail[k] as number;
        }
        if (pattern[i] === pattern[k]) {
            k += 1;
        }
        fail[i + 1] = k;
    }
    return fail;
}

/** Next automaton state from q on character c. */
function transition(pattern: string, fail: number[], q: number, c: string): number {
    let state = q;
    while (state > 0 && pattern[state] !== c) {
        state = fail[state] as number;
    }
    if (pattern[state] === c) {
        state += 1;
    }
    return state;
}

/**
 * The automaton-DP generator.
 *
 * @param input `{ pattern, length, alphabet }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pattern?: string; length?: number; alphabet?: string[] } | null) ?? {};
    const pattern = String(task.pattern ?? "010").slice(0, 12);
    const requested = task.length ?? 6;
    const length = Number.isFinite(requested)
        ? Math.max(0, Math.min(30, Math.floor(requested)))
        : 6;
    const alphabet = (Array.isArray(task.alphabet) ? task.alphabet : ["0", "1"]).slice(0, 8);
    const m = pattern.length;
    let step = 0;

    // Edge case: an empty pattern already occurs everywhere.
    if (m === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "Empty pattern already occurs – no string avoids it.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { count: 0 },
        };
        return;
    }

    const fail = failure(pattern);
    const ways: number[][] = Array.from({ length: length + 1 }, () =>
        new Array<number>(m + 1).fill(0),
    );
    ways[0]![0] = 1;

    yield {
        stepNumber: step,
        entities: makeCells(ways),
        edges: [],
        description: `Avoid "${pattern}" in strings of length ${length} over {${alphabet.join(", ")}}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: length + 1, cols: m + 1 },
    };
    step += 1;

    for (let l = 0; l < length; l += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(ways),
            edges: [],
            description: `Row ${l} is final; fill row ${l + 1} from increasing lengths.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows: length + 1, cols: m + 1, l },
        };
        step += 1;
        for (let q = 0; q < m; q += 1) {
            const count = ways[l]?.[q] ?? 0;
            if (count === 0) {
                continue;
            }
            for (const c of alphabet) {
                const next = transition(pattern, fail, q, c);
                if (next === m) {
                    continue;
                }
                ways[l + 1]![next] = (ways[l + 1]?.[next] ?? 0) + count;
            }
            yield {
                stepNumber: step,
                entities: makeCells(
                    ways,
                    new Map<string, EntityState>([[`${l},${q}`, "comparing"]]),
                ),
                edges: [],
                description: `Added ${count} prefix(es) from state ${q} to each non-accepting next state.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { rows: length + 1, cols: m + 1, l, q },
            };
            step += 1;

            const states = new Map<string, EntityState>([
                [`${l},${q}`, "comparing"],
                [`${l + 1},${q === 0 ? 0 : q}`, "highlight"],
            ]);
            yield {
                stepNumber: step,
                entities: makeCells(ways, states),
                edges: [],
                description: `State ${q} at length ${l} has ${count} prefixes; expand each character.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { rows: length + 1, cols: m + 1, l, q },
            };
            step += 1;
        }
    }

    const finalRow = ways[length] ?? [];
    const count = finalRow.reduce((sum, value) => sum + value, 0);
    yield {
        stepNumber: step,
        entities: makeCells(
            ways,
            new Map(
                Array.from(
                    { length: m },
                    (_, q) => [`${length},${q}`, "sorted"] as [string, EntityState],
                ),
            ),
        ),
        edges: [],
        description: `${count} strings of length ${length} avoid "${pattern}".`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { count, rows: length + 1, cols: m + 1 },
    };
}

/** The automaton-DP module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of remembering the whole prefix of a string, the KMP automaton remembers only the longest suffix that is also a prefix of the pattern. That single state is enough to know what happens on the next character. The DP then counts how many strings of each length sit in each state, dropping any transition that completes the pattern.",
        invariants: [
            "State q means the longest matched pattern prefix has length q.",
            "ways[l][q] counts length-l strings that end in state q and have not matched the pattern.",
            "State m is absorbing for a match and is never counted.",
        ],
        correctness:
            "The KMP automaton is deterministic and recognizes exactly the strings whose current suffix matches the longest possible pattern prefix. A string contains the pattern iff its run reaches state m. Therefore the DP, which propagates every string along its unique state path and deletes paths reaching m, counts exactly the avoiding strings. Induction on length proves each ways row is correct.",
        complexityRationale:
            "There are L·m state cells and each tries |alphabet| transitions, so time is O(L·m·|alphabet|). The full table uses O(L·m) space.",
        uses: [
            "Counting strings that avoid forbidden substrings",
            "Automaton-based DP in bioinformatics and text generation",
            "Teaching the automaton-DP construction",
        ],
        references: [
            "Knuth, Morris, and Pratt, 'Fast pattern matching in strings', SIAM J. Computing, 1977",
            "Aho, Hopcroft, and Ullman, The Design and Analysis of Computer Algorithms, automata chapter",
        ],
        workedExample:
            'For pattern "010" and length 3 over {0,1}, eight strings exist and only "010" contains the pattern, so the answer is 7. The automaton reaches state 3 exactly on that string.',
    },
    id: "kmp-automaton-dp",
    name: "KMP Automaton DP (Pattern Avoidance)",
    category: "dynamic-programming",
    complexity: { time: "O(L·m·|Σ|)", space: "O(L·m)" },
    defaultInput: { pattern: "010", length: 6, alphabet: ["0", "1"] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up ways[0][0] <- 1 and compile the KMP failure links; ways[l][q] counts length-l prefixes in automaton state q",
        "for each character c: next <- transition(q, c); if next is the accepting state m, drop the string",
        "otherwise ways[l+1][next] <- ways[l+1][next] + ways[l][q]",
        "fill lengths in increasing order so each row is final",
        "answer <- sum of ways[L][q] over states q < m",
    ],
};

export default module;
