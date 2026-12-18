/**
 * boggle-solver.ts - Find every dictionary word on a Boggle board.
 *
 * A trie of the dictionary turns the board search into a walk: from each cell
 * a depth-first search follows adjacent unused cells and moves down the trie
 * one letter at a time. A branch dies as soon as the trie has no matching
 * child, and a word is recorded whenever the current trie node is terminal.
 *
 *   Time:  O(cells * 8^L) worst case, for the longest word length L
 *   Space: O(dictionary letters + L)
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";

type Task = { board?: string[][]; words?: string[] };

const DEFAULT_BOARD: string[][] = [
    ["c", "a", "t"],
    ["o", "d", "o"],
    ["g", "s", "e"],
];

const DEFAULT_WORDS = [
    "cat",
    "cot",
    "dog",
    "dot",
    "dots",
    "code",
    "cog",
    "sat",
    "set",
    "tad",
    "tog",
    "zebra",
];

interface TrieNode {
    children: Map<string, TrieNode>;
    word: string | null;
}

function makeTrie(words: string[]): TrieNode {
    const root: TrieNode = { children: new Map(), word: null };
    for (const word of words) {
        if (word.length === 0) continue;
        let node = root;
        for (const letter of word) {
            let next = node.children.get(letter);
            if (next === undefined) {
                next = { children: new Map(), word: null };
                node.children.set(letter, next);
            }
            node = next;
        }
        node.word = word;
    }
    return root;
}

function cell(
    row: number,
    col: number,
    letter: string,
    state: EntityState,
): VisualFrame["entities"][number] {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label: letter,
        value: letter,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const board =
        Array.isArray(task.board) && task.board.length > 0
            ? task.board
                  .filter((row): row is string[] => Array.isArray(row))
                  .slice(0, 8)
                  .map((row) => row.slice(0, 8).map((letter) => String(letter)))
            : DEFAULT_BOARD;
    const words =
        Array.isArray(task.words) && task.words.length > 0
            ? task.words.filter((word): word is string => typeof word === "string").slice(0, 100)
            : DEFAULT_WORDS;
    const rows = board.length;
    const cols = board.reduce((width, row) => Math.max(width, row.length), 0);
    const trie = makeTrie(words);

    const path: Array<[number, number]> = [];
    const found = new Set<string>();
    let prefix = "";
    let step = 0;
    // The DFS is exponential in the longest word, so exploration has a fixed budget.
    let budget = 2000;

    const frame = (
        hot: [number, number] | null,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const pathSet = new Set(path.map(([row, col]) => `${row}-${col}`));
        const entities: VisualFrame["entities"] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < (board[row]?.length ?? 0); col += 1) {
                const letter = board[row]?.[col] ?? "";
                const state: EntityState =
                    hot !== null && hot[0] === row && hot[1] === col
                        ? "comparing"
                        : pathSet.has(`${row}-${col}`)
                          ? "path"
                          : "idle";
                entities.push(cell(row, col, letter, state));
            }
        }
        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                prefix,
                found: [...found].sort(),
                foundCount: found.size,
                pathLength: path.length,
                ...extra,
            },
        };
        step += 1;
        return result;
    };

    const trieLetters = (() => {
        let count = 0;
        const walk = (node: TrieNode): void => {
            count += 1;
            for (const child of node.children.values()) walk(child);
        };
        walk(trie);
        return count;
    })();

    yield frame(
        null,
        `Build a trie from ${words.length} dictionary word(s): ${trieLetters} node(s).`,
        0,
    );

    const neighborsOf = (row: number, col: number): Array<[number, number]> => {
        const result: Array<[number, number]> = [];
        for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
                if (dr === 0 && dc === 0) continue;
                const nextRow = row + dr;
                const nextCol = col + dc;
                if (
                    nextRow >= 0 &&
                    nextRow < rows &&
                    nextCol >= 0 &&
                    nextCol < (board[nextRow]?.length ?? 0)
                ) {
                    result.push([nextRow, nextCol]);
                }
            }
        }
        return result;
    };

    function* dfs(
        row: number,
        col: number,
        node: TrieNode,
        used: Set<string>,
    ): Generator<VisualFrame, void, unknown> {
        const key = `${row}-${col}`;
        if (budget <= 0) return;
        budget -= 1;
        const letter = board[row]?.[col] ?? "";
        const next = node.children.get(letter);
        used.add(key);
        path.push([row, col]);
        prefix += letter;

        if (next === undefined) {
            yield frame([row, col], `No trie child for "${letter}"; backtrack.`, 3);
        } else {
            yield frame([row, col], `Visit ${row},${col} = "${letter}"; prefix is "${prefix}".`, 2);
            if (next.word !== null && !found.has(next.word)) {
                found.add(next.word);
                yield frame([row, col], `"${next.word}" is a dictionary word on this path.`, 4);
            }
            const neighbors = neighborsOf(row, col).filter(([r, c]) => !used.has(`${r}-${c}`));
            yield frame(
                [row, col],
                `Explore ${neighbors.length} unvisited neighbor(s) of ${row},${col}.`,
                5,
                {
                    neighbors: neighbors.map(([r, c]) => `${r},${c}`),
                },
            );
            for (const [nextRow, nextCol] of neighbors) yield* dfs(nextRow, nextCol, next, used);
        }

        used.delete(key);
        path.pop();
        prefix = prefix.slice(0, -1);
        yield frame([row, col], `Unmark ${row},${col} and return.`, 2);
    }

    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < (board[row]?.length ?? 0); col += 1) {
            yield frame([row, col], `Start a search from cell ${row},${col}.`, 1);
            yield* dfs(row, col, trie, new Set<string>());
        }
    }

    yield frame(
        null,
        budget > 0
            ? `Done: found ${found.size} word(s): ${[...found].sort().join(", ") || "none"}.`
            : `Done after the search budget ran out: found ${found.size} word(s): ${[...found].sort().join(", ") || "none"}.`,
        6,
        {
            words: [...found].sort(),
            truncated: budget <= 0,
        },
    );
}

const module: AlgorithmModule = {
    id: "boggle-solver",
    name: "Boggle Solver",
    category: "string",
    complexity: { time: "O(cells * 8^L)", space: "O(dictionary letters + L)" },
    defaultInput: { board: DEFAULT_BOARD, words: DEFAULT_WORDS },
    visualType: "grid",
    run,
    pseudocode: [
        "build a trie from the dictionary",
        "for each cell, start a depth-first search",
        "mark the cell visited, move to the matching trie child, and unmark it when the search returns",
        "if there is no trie child, backtrack",
        "if the trie node ends a word, record the prefix",
        "visit each unvisited neighbor within one step",
        "done: return the words found",
    ],
    education: {
        intuition:
            "Checking every dictionary word against every board path would repeat a huge amount of work. A trie shares prefixes, so one board walk can test all words at once: each step descends one trie edge, and a missing edge prunes the whole branch.",
        invariants: [
            "The current prefix is exactly the sequence of letters on the current path.",
            "The trie node always corresponds to that prefix.",
            "No cell appears twice in the current path, and every recorded word has a valid path on the board.",
        ],
        correctness:
            "Every board path is explored from each starting cell by following all unvisited neighbors, so the search reaches every simple path. A word is recorded exactly when its full prefix is on the path and the trie node for that prefix is terminal. Conversely, every recorded word came from such a path, so the recorded set is exactly the dictionary words present on the board.",
        complexityRationale:
            "In the worst case the board is full of one letter and the dictionary shares long prefixes, so the search may explore exponentially many paths of length L, bounded by O(8^L) per cell. The trie stores each dictionary letter once, and the recursion holds at most L path entries.",
        uses: [
            "Word games and puzzle solvers",
            "Teaching trie-guided backtracking",
            "Finding vocabulary terms in letter grids or molecular sequence tables",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 3, trie and backtracking sections",
            "Sedgewick and Wayne, Algorithms, word search and trie exercises",
        ],
        workedExample:
            "On the board c a t / o d o / g s e, the path c-a-t spells cat, and d-o-t spells dot. The prefix d-o-g has no trie edge after do on that path, so that branch stops early.",
    },
};

export default module;
