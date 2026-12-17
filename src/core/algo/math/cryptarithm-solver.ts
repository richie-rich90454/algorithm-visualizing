/**
 * cryptarithm-solver.ts - Solve alphametics such as SEND + MORE = MONEY.
 *
 * Every letter stands for one decimal digit, different letters get different
 * digits, and a leading letter cannot be zero. The solver assigns digits in a
 * fixed letter order and, after every assignment, re-checks the columns that
 * are now fully assigned, carrying from right to left. A column whose result
 * digit does not match the sum modulo ten prunes the branch immediately.
 *
 *   Time:  O(10! / (10 - L)!) worst case for L letters, pruned in practice
 *   Space: O(L) for the assignment and recursion
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface ColumnCheck {
    column: number;
    sum: number;
    carryIn: number;
    carryOut: number;
    resultDigit: number;
    ok: boolean;
}

function normalizeWord(value: unknown): string {
    return String(value ?? "")
        .toUpperCase()
        .replace(/[^A-Z]/g, "");
}

function lettersOf(addends: string[], result: string): string[] {
    const seen = new Set<string>();
    const order: string[] = [];
    for (const word of [...addends, result]) {
        for (const ch of word) {
            if (!seen.has(ch)) {
                seen.add(ch);
                order.push(ch);
            }
        }
    }
    return order;
}

/**
 * Assign letters so that the rightmost columns are completed first: sort by the
 * smallest column index a letter appears in, then by first appearance. This lets
 * column checks prune long before every letter is placed.
 */
function searchOrder(addends: string[], result: string): string[] {
    const words = [...addends, result];
    const rightmost = new Map<string, number>();
    const firstSeen = new Map<string, number>();
    let sequence = 0;
    for (const word of words) {
        [...word].forEach((ch, index) => {
            const column = word.length - 1 - index;
            if (!rightmost.has(ch) || column < (rightmost.get(ch) as number))
                rightmost.set(ch, column);
        });
    }
    for (const word of words) {
        for (const ch of word) {
            if (!firstSeen.has(ch)) firstSeen.set(ch, sequence);
            sequence += 1;
        }
    }
    return [...rightmost.keys()].sort(
        (a, b) =>
            (rightmost.get(a) as number) - (rightmost.get(b) as number) ||
            (firstSeen.get(a) as number) - (firstSeen.get(b) as number),
    );
}

function checkColumns(
    assign: Map<string, number>,
    addends: string[],
    result: string,
): { ok: boolean; checks: ColumnCheck[] } {
    const width = Math.max(result.length, ...addends.map((word) => word.length));
    const checks: ColumnCheck[] = [];
    let carry = 0;
    for (let column = 0; column < width; column += 1) {
        const addendLetters: string[] = [];
        for (const word of addends) {
            const index = word.length - 1 - column;
            if (index >= 0) addendLetters.push(word[index] as string);
        }
        const resultIndex = result.length - 1 - column;
        const resultLetter = resultIndex >= 0 ? (result[resultIndex] as string) : null;
        const involved = resultLetter ? [...addendLetters, resultLetter] : addendLetters;
        if (involved.some((letter) => !assign.has(letter))) return { ok: true, checks };
        if (!resultLetter) return { ok: false, checks };

        let sum = carry;
        for (const letter of addendLetters) sum += assign.get(letter) as number;
        const resultDigit = assign.get(resultLetter) as number;
        const carryOut = Math.floor(sum / 10);
        const ok = sum % 10 === resultDigit;
        checks.push({ column, sum, carryIn: carry, carryOut, resultDigit, ok });
        if (!ok) return { ok: false, checks };
        carry = carryOut;
    }
    return { ok: carry === 0, checks };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { addends?: string[]; result?: string } | null) ?? {};
    const rawAddends = Array.isArray(cfg.addends) ? cfg.addends : ["SEND", "MORE"];
    const addends = rawAddends
        .map(normalizeWord)
        .filter((word) => word.length > 0)
        .slice(0, 3);
    const result = normalizeWord(cfg.result ?? "MONEY");
    const safeAddends = addends.length > 0 ? addends : ["SEND", "MORE"];
    const safeResult = result.length > 0 ? result : "MONEY";

    const letters = lettersOf(safeAddends, safeResult);
    const order = searchOrder(safeAddends, safeResult);
    const leading = new Set<string>([...safeAddends, safeResult].map((word) => word[0] as string));
    const assign = new Map<string, number>();
    const used = Array.from({ length: 10 }, () => false);
    let solution: Record<string, number> | null = null;
    let currentLetter: string | null = null;
    let assignments = 0;
    let backtracks = 0;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const pushWord = (word: string, row: number, kind: string): void => {
            [...word].forEach((ch, col) => {
                const digit = assign.get(ch);
                entities.push({
                    id: `${kind}-${row}-${col}`,
                    type: "character" as const,
                    label: digit === undefined ? ch : `${ch}${digit}`,
                    value: ch,
                    state: (ch === currentLetter
                        ? "active"
                        : digit === undefined
                          ? "idle"
                          : "sorted") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, letter: ch, digit: digit ?? -1 },
                });
            });
        };
        safeAddends.forEach((word, row) => pushWord(word, row, "add"));
        pushWord(safeResult, safeAddends.length + 1, "res");
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                letters: letters.join(""),
                assignments,
                backtracks,
                assignment: Object.fromEntries(assign),
                ...meta,
            },
        };
    };

    yield frame(
        0,
        `Solve ${safeAddends.join(" + ")} = ${safeResult} with ${letters.length} letters.`,
        { phase: "setup" },
    );
    step += 1;

    if (letters.length > 10) {
        yield frame(6, "More than ten distinct letters, so no digit assignment exists.", {
            solved: false,
        });
        return;
    }

    function* search(index: number): Generator<VisualFrame, boolean, unknown> {
        if (index === order.length) {
            const finalCheck = checkColumns(assign, safeAddends, safeResult);
            if (finalCheck.ok) {
                solution = Object.fromEntries(assign);
                yield frame(
                    5,
                    `Every column matches and the final carry is zero: ${JSON.stringify(solution)}.`,
                    { solved: true },
                );
                step += 1;
                return true;
            }
            return false;
        }

        const letter = order[index] as string;
        currentLetter = letter;
        for (let digit = 0; digit <= 9; digit += 1) {
            if (used[digit]) continue;
            if (digit === 0 && leading.has(letter)) continue;

            assign.set(letter, digit);
            used[digit] = true;
            assignments += 1;
            yield frame(1, `Assign ${letter} = ${digit}.`, { letter, digit });
            step += 1;

            const check = checkColumns(assign, safeAddends, safeResult);
            for (const column of check.checks) {
                yield frame(
                    2,
                    `Column ${column.column}: ${column.sum} with carry in ${column.carryIn}.`,
                    { column: column.column },
                );
                step += 1;
                yield frame(
                    3,
                    column.ok
                        ? `Sum ${column.sum} ends in ${column.sum % 10}, matching result digit ${column.resultDigit}.`
                        : `Sum ${column.sum} ends in ${column.sum % 10}, but the result digit is ${column.resultDigit}.`,
                    { column: column.column },
                );
                step += 1;
                if (!column.ok) break;
                if (column.carryOut > 0) {
                    yield frame(4, `Carry ${column.carryOut} into column ${column.column + 1}.`, {
                        carry: column.carryOut,
                    });
                    step += 1;
                }
            }

            if (check.ok && (yield* search(index + 1))) return true;

            assign.delete(letter);
            used[digit] = false;
            backtracks += 1;
            yield frame(1, `Undo ${letter} = ${digit} and try another digit.`, { letter, digit });
            step += 1;
        }
        currentLetter = null;
        return false;
    }

    yield* search(0);

    currentLetter = null;
    yield frame(
        6,
        solution
            ? `Done: ${JSON.stringify(solution)} satisfies ${safeAddends.join(" + ")} = ${safeResult}.`
            : `Done: no assignment of digits satisfies ${safeAddends.join(" + ")} = ${safeResult}.`,
        {
            solved: solution !== null,
            solution: solution ?? {},
            totalAssignments: assignments,
            totalBacktracks: backtracks,
        },
    );
}

const mod: AlgorithmModule = {
    id: "cryptarithm-solver",
    name: "Cryptarithm Solver",
    category: "math",
    complexity: { time: "O(10! / (10 - L)!) worst case", space: "O(L)" },
    defaultInput: { addends: ["AB", "B"], result: "BA" },
    visualType: "grid",
    run,
    pseudocode: [
        "collect the letters; a leading letter cannot be zero",
        "assign the next unused digit to the next letter, undoing it if a column fails",
        "for each fully assigned column, add its digits and the carry",
        "require the result letter to equal that sum modulo ten",
        "carry the quotient into the next column",
        "when all letters are assigned and the carry is zero, record the solution",
        "done: report the solution or that none exists",
    ],
    education: {
        intuition:
            "A cryptarithm hides digits behind letters. Reading the addition column by column turns each column into a small arithmetic constraint: the digits in that column plus the carry must end in the result digit. Assigning one letter at a time and pruning as soon as a finished column disagrees explores only a tiny fraction of the ten-factorial possibilities.",
        invariants: [
            "Every assigned letter has a digit, and no two letters share a digit.",
            "A leading letter is never assigned zero.",
            "Every fully assigned column already checked satisfies sum mod 10 = result digit.",
            "The carry used in a column is the quotient produced by the column to its right.",
        ],
        correctness:
            "The search assigns each letter exactly one digit from an unused set, so every complete assignment is a bijection between letters and digits. A complete assignment is accepted only if all columns match and the final carry is zero, which is exactly the definition of a valid addition. Pruning removes a branch only when a fully assigned column already mismatches, and no completion can repair a column whose digits are fixed, so no solution is lost.",
        complexityRationale:
            "There are 10 choices for the first letter, 9 for the second, and so on, giving at most 10! / (10 - L)! assignments for L letters. Each assignment re-checks at most the word length columns, and leading-zero and column pruning usually cut the tree dramatically. The recursion stores one digit per letter.",
        uses: [
            "Teaching constraint propagation and backtracking",
            "Solving classic puzzles such as SEND + MORE = MONEY",
            "Generating and verifying puzzle instances for competitions",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 4A (combinatorial search)",
            "Brooke, Cryptarithm puzzles, Strand Magazine, 1924 (SEND + MORE = MONEY)",
        ],
        workedExample:
            "For SEND + MORE = MONEY the solution is S=9, E=5, N=6, D=7, M=1, O=0, R=8, Y=2, giving 9567 + 1085 = 10652. The units column 7 + 5 = 12 fixes Y = 2 with a carry of 1, and the carries then propagate leftward.",
    },
};

export default mod;
