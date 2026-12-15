/**
 * different-ways-to-add-parentheses.ts - Different Ways to Add Parentheses
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a list of numbers and binary operators between them, return every value
 * obtainable by fully parenthesizing the expression. An interval of operands
 * can be split at any operator, so the set of values for [i..j] is the union
 * over splits k of every combination of a value from [i..k] with one from
 * [k+1..j]:
 *
 *   values[i][j] = union over k of { a op[k] b : a in values[i][k], b in values[k+1][j] }
 *
 * Different parenthesizations can produce the same number, so each interval
 * keeps a set rather than a multiset.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3 * R^2) where R is the largest value-set size
 *   Space: O(n^2 * R)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row i and column j hold the value set of the interval [i..j].
 *   - The target interval is YELLOW (comparing).
 *   - The two source intervals of a split are BLUE (active).
 *   - Finished intervals are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - values[i][i] is exactly { numbers[i] }.
 *   - Every value in values[i][j] comes from some split and some operator.
 *   - Sets are stored in insertion order, so frames are deterministic.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cell entities for a small matrix.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: Array<Array<number | string>>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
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

/** Apply one binary operator to a pair of values. */
function apply(op: string, a: number, b: number): number {
    if (op === "+") return a + b;
    if (op === "-") return a - b;
    if (op === "*") return a * b;
    return a + b;
}

/**
 * Interval DP that enumerates every parenthesization result.
 *
 * @param input `{ numbers, ops }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { numbers?: number[]; ops?: string[] } | null) ?? {};
    const numbers = (Array.isArray(task.numbers) ? task.numbers : [2, 1, 1])
        .slice(0, 7)
        .map((value) => Math.floor(Number(value)) || 0);
    const ops = (Array.isArray(task.ops) ? task.ops : ["-", "-"])
        .slice(0, Math.max(0, numbers.length - 1))
        .map((op) => String(op).slice(0, 1));
    const n = numbers.length;
    const values: Array<Array<Set<number>>> = Array.from({ length: n }, () =>
        Array.from({ length: n }, () => new Set<number>()),
    );
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const matrix: Array<Array<number | string>> = [];
        for (let i = 0; i < n; i += 1) {
            const row: Array<number | string> = [];
            for (let j = 0; j < n; j += 1) {
                const set = j >= i ? values[i]?.[j] : undefined;
                const list = set ? [...set] : [];
                row.push(list.length === 0 ? "\u00b7" : list.join("|"));
            }
            matrix.push(row);
        }
        return {
            stepNumber: step++,
            entities: makeCells(matrix, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { n, ...meta },
        };
    };

    if (n === 0) {
        yield frame(6, new Map(), "Empty expression: there are no results.");
        return;
    }

    for (let i = 0; i < n; i += 1) {
        values[i]![i]!.add(numbers[i] ?? 0);
        yield frame(
            0,
            new Map([[`${i},${i}`, "sorted"]]),
            `Base interval [${i}, ${i}] holds the single value ${numbers[i] ?? 0}.`,
            { i },
        );
    }

    for (let length = 2; length <= n; length += 1) {
        yield frame(
            1,
            new Map(),
            `Combine intervals of length ${length}.`,
            { length },
        );
        for (let i = 0; i + length - 1 < n; i += 1) {
            const j = i + length - 1;
            yield frame(
                2,
                new Map([[`${i},${j}`, "comparing"]]),
                `Solve interval [${i}, ${j}] by trying every split.`,
                { i, j },
            );
            for (let k = i; k < j; k += 1) {
                const left = [...(values[i]?.[k] ?? [])];
                const right = [...(values[k + 1]?.[j] ?? [])];
                yield frame(
                    3,
                    new Map([
                        [`${i},${j}`, "comparing"],
                        [`${i},${k}`, "active"],
                        [`${k + 1},${j}`, "active"],
                    ]),
                    `Split at operator ${k} ("${ops[k] ?? "+"}"): ${left.length} left value(s) times ${right.length} right value(s).`,
                    { i, j, k },
                );
                for (const a of left) {
                    for (const b of right) {
                        yield frame(
                            4,
                            new Map([
                                [`${i},${j}`, "comparing"],
                                [`${i},${k}`, "active"],
                                [`${k + 1},${j}`, "active"],
                            ]),
                            `Pair ${a} and ${b} under "${ops[k] ?? "+"}".`,
                            { i, j, k, a, b },
                        );
                        const result = apply(ops[k] ?? "+", a, b);
                        values[i]![j]!.add(result);
                        yield frame(
                            5,
                            new Map([[`${i},${j}`, "highlight"]]),
                            `Add ${result} to values[${i}][${j}].`,
                            { i, j, result },
                        );
                    }
                }
            }
        }
    }

    const answer = [...(values[0]?.[n - 1] ?? [])].sort((a, b) => a - b);
    yield frame(
        6,
        new Map([[`0,${n - 1}`, "sorted"]]),
        `Done: the expression yields ${answer.length} distinct value(s): ${answer.join(", ")}.`,
        { results: answer, answer: answer.join(",") },
    );
}

/** The parenthesization enumeration module, registered with the engine. */
const module: AlgorithmModule = {
    id: "different-ways-to-add-parentheses",
    name: "Different Ways to Add Parentheses",
    category: "dynamic-programming",
    complexity: { time: "O(n^3 * R^2)", space: "O(n^2 * R)" },
    defaultInput: { numbers: [2, 1, 1], ops: ["-", "-"] },
    visualType: "grid",
    run,
    pseudocode: [
        "values[i][i] <- { numbers[i] } for every i",
        "for length <- 2 to n:",
        "for i <- 0 to n - length: j <- i + length - 1",
        "for k <- i to j - 1:",
        "for each a in values[i][k] and b in values[k+1][j]:",
        "add a op[k] b to values[i][j]",
        "done: values[0][n-1] is every possible result",
    ],
    education: {
        intuition:
            "Every fully parenthesized expression has a last operator applied at the top level, which splits the operands into a left interval and a right interval. If all results of each side are known, the top-level results are all pairwise combinations. Solving intervals from short to long therefore computes everything without repetition.",
        invariants: [
            "values[i][j] contains exactly the results of fully parenthesizing operands i through j.",
            "Intervals are processed in increasing length, so both sides of any split are already final.",
            "Repeated values are stored once because a set is used.",
        ],
        correctness:
            "Any parenthesization of [i..j] has a top-level split k, with a parenthesization of [i..k] on the left and one of [k+1..j] on the right. By induction those sides are already in the table, so the pair loop adds the expression's value. Conversely every pair added corresponds to a real parenthesization, since concatenating the two side parenthesizations with op[k] is valid. Hence the final set is exactly the set of possible values.",
        complexityRationale:
            "There are O(n^2) intervals and O(n) splits each, and a split combines up to R left values with R right values, giving O(n^3 * R^2) time. Storing a set of up to R values for each interval uses O(n^2 * R) space.",
        uses: [
            "Evaluating all parse trees of an arithmetic expression",
            "Comparing operator precedence alternatives",
            "Testing arithmetic identities on small inputs",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, 4th edition, MIT Press, 2022",
            "Aho, Hopcroft, and Ullman, The Design and Analysis of Computer Algorithms, Addison-Wesley, 1974",
            "LeetCode problem 241, Different Ways to Add Parentheses",
        ],
        workedExample:
            "For 2 - 1 - 1, splitting after the first minus gives 2 - (1 - 1) = 2, and splitting after the second gives (2 - 1) - 1 = 0. The distinct results are 0 and 2.",
    },
};

export default module;
