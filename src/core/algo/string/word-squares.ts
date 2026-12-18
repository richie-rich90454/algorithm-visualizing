/**
 * word-squares.ts – Word Squares
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A word square is a grid of words where the k-th row and the k-th column are
 * the same word. Building one row at a time, the letters already placed force
 * a prefix for every column, so a prefix trie of the word list can prune the
 * search: a candidate row is only kept when each of its column prefixes is
 * still a prefix of some word.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · L) to build the trie plus the pruned backtracking search
 *   Space: O(W · L) for the trie
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The row being filled is YELLOW (comparing).
 *   - Letters already fixed are BLUE (active).
 *   - A completed square turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every prefix check is a trie walk, so rejected branches die early.
 *   - The search is deterministic once the word list is sorted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A node in the prefix trie of the word list. */
interface TrieNode {
    children: Map<string, TrieNode>;
}

/** Create an empty trie node. */
function node(): TrieNode {
    return { children: new Map() };
}

/** Insert a word into the trie. */
function insert(root: TrieNode, word: string): void {
    let current = root;
    for (const ch of word) {
        let next = current.children.get(ch);
        if (!next) {
            next = node();
            current.children.set(ch, next);
        }
        current = next;
    }
}

/** Whether `prefix` labels a path in the trie. */
function hasPrefix(root: TrieNode, prefix: string): boolean {
    let current = root;
    for (const ch of prefix) {
        const next = current.children.get(ch);
        if (!next) return false;
        current = next;
    }
    return true;
}

/** Build the letter cells for the rows placed so far plus an optional candidate. */
function makeCells(
    rows: string[],
    candidate: string | null,
    size: number,
    currentRow: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const paint = (word: string, row: number, state: EntityState): void => {
        for (let col = 0; col < size; col += 1) {
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: word[col] ?? "",
                value: word[col] ?? "",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    };
    rows.forEach((word, row) => paint(word, row, row === currentRow ? "comparing" : "active"));
    if (candidate !== null) paint(candidate, currentRow, "comparing");
    return cells;
}

/**
 * The word-squares generator.
 *
 * @param input `{ words }` – the dictionary.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { words?: string[] } | null) ?? {};
    const words = Array.isArray(task.words)
        ? [
              ...new Set(task.words.filter((word) => typeof word === "string" && word.length > 0)),
          ].sort()
        : ["area", "ball", "lady", "lead", "wall"];

    const root = node();
    for (const word of words) insert(root, word);

    const byLength = new Map<number, string[]>();
    for (const word of words) {
        const group = byLength.get(word.length) ?? [];
        group.push(word);
        byLength.set(word.length, group);
    }

    const squares: string[][] = [];
    let step = 0;
    let rows: string[] = [];
    let size = 0;

    const frame = (
        description: string,
        line: number,
        candidate: string | null,
        currentRow: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(rows, candidate, size, currentRow),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: rows.slice(),
            squares: squares.map((square) => square.slice()),
            found: squares.length,
            ...extra,
        },
    });

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Build a prefix trie over ${words.length} word(s).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { found: 0 },
    };
    step += 1;

    const sortedLengths = [...byLength.keys()].sort((a, b) => a - b);
    for (const length of sortedLengths) {
        const group = byLength.get(length) ?? [];
        if (group.length === 0) continue;

        size = length;
        rows = [];
        yield frame(`Words of length ${length}: ${group.length} candidates.`, 1, null, -1);
        step += 1;

        const place = function* place(row: number): Generator<VisualFrame, void, unknown> {
            if (row === length) {
                squares.push(rows.slice());
                yield frame(`Complete square: ${rows.join(" / ")}.`, 7, null, row - 1, {
                    complete: true,
                });
                step += 1;
                return;
            }

            if (row === 0) {
                for (const word of group) {
                    rows.push(word);
                    yield frame(`First row: try "${word}".`, 2, null, 0);
                    step += 1;
                    yield* place(1);
                    rows.pop();
                }
                return;
            }

            yield frame(`Fill row ${row}.`, 3, null, row);
            step += 1;
            const prefix = rows.map((word) => word[row] ?? "").join("");
            yield frame(`Columns require prefix "${prefix}".`, 4, null, row);
            step += 1;

            for (const word of group) {
                if (!word.startsWith(prefix)) continue;
                yield frame(`Try "${word}" for row ${row}.`, 5, word, row);
                step += 1;

                let valid = true;
                for (let col = 0; col < length; col += 1) {
                    const columnPrefix =
                        rows.map((placed) => placed[col] ?? "").join("") + (word[col] ?? "");
                    if (!hasPrefix(root, columnPrefix)) {
                        valid = false;
                        yield frame(
                            `Reject "${word}": column ${col} prefix "${columnPrefix}" is impossible.`,
                            6,
                            word,
                            row,
                        );
                        step += 1;
                        break;
                    }
                }
                if (!valid) continue;

                yield frame(`Accept "${word}" for row ${row}.`, 6, word, row);
                step += 1;
                rows.push(word);
                yield* place(row + 1);
                rows.pop();
            }
        };

        yield* place(0);
    }

    yield frame(`Done: found ${squares.length} word square(s).`, 8, null, -1);
}

/** The Word Squares module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Read a word square column by column: once the first k rows are fixed, the next row must begin with the k-th column's letters. A prefix trie answers 'can any word still start with this?' in one walk, so dead branches are cut before they grow.",
        invariants: [
            "Every placed row starts with the prefix demanded by the columns above it.",
            "Every column prefix of the partial grid is a prefix of at least one dictionary word.",
            "A square is recorded only when all rows and columns agree.",
        ],
        correctness:
            "Induction on the row index. The prefix constraint is necessary because the k-th row must equal the k-th column, whose first k letters are already fixed. The trie test rejects exactly the candidates that cannot be extended, and accepting a full grid means every row equals its column, so the output is precisely the set of word squares.",
        complexityRationale:
            "Building the trie costs one step per character of every word. The search explores only prefixes that occur in the dictionary, so its cost is bounded by the number of valid partial squares times the word length, which is far below the brute-force W^L enumeration.",
        uses: [
            "Constructing symmetric word puzzles and acrostics",
            "Teaching trie-guided backtracking",
            "Filtering dictionaries by positional constraints",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, trie and backtracking sections",
            "LeetCode, Problem 425: Word Squares",
        ],
        workedExample:
            "With area, lead, wall, lady, and ball, the rows wall / area / lead / lady form a square: the first column reads w-a-l-l and matches the first row, and every other column matches its row as well.",
    },
    id: "word-squares",
    name: "Word Squares",
    category: "string",
    complexity: { time: "O(W·L + search)", space: "O(W·L)" },
    defaultInput: { words: ["area", "ball", "lady", "lead", "wall"] },
    visualType: "grid",
    run,
    pseudocode: [
        "group the words by length and build a prefix trie",
        "for each length L with at least L words",
        "place the first row from any word of length L",
        "for each next row k",
        "the required prefix is the k-th column of the rows placed so far",
        "try each word that starts with that prefix",
        "keep it only if every column prefix is still a trie prefix",
        "when L rows are placed, record the square",
        "done: every word square in the dictionary",
    ],
};

export default module;
