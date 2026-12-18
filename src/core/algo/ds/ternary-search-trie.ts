/**
 * ternary-search-trie.ts – Ternary Search Trie (TST)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A ternary search trie is a space-saving trie: each node has only three
 * children (less, equal, greater) instead of a full alphabet. A search walks
 * down comparing characters, branching left/right for mismatches and down the
 * equal child for matches. It combines the speed of a trie with the memory of
 * a BST.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Search / insert: O(L + log n) where L is the word length
 *   Space:           O(total characters) – 3 pointers per node
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are circles labeled with characters.
 *   - The three edges (LT, EQ, GT) are colored distinctly.
 *   - The search path is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Three children instead of the whole alphabet" is the idea.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Ternary Search Trie generator.
 *
 * @param input `{ words, search }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { words?: string[]; search?: string } | null) ?? {};
    const words = task.words ?? ["cat", "car", "cup", "dog"];
    const search = task.search ?? "car";

    let step = 0;

    // Build a TST node structure.
    type TNode = {
        char: string;
        lt: TNode | null;
        eq: TNode | null;
        gt: TNode | null;
        end: boolean;
        id: number;
    };
    let nextId = 0;
    let root: TNode | null = null;

    const insert = (node: TNode | null, word: string, depth: number): TNode => {
        const char = word[depth] as string;
        if (!node) {
            node = { char, lt: null, eq: null, gt: null, end: false, id: nextId };
            nextId += 1;
        }
        if (char < node.char) {
            node.lt = insert(node.lt, word, depth);
        } else if (char > node.char) {
            node.gt = insert(node.gt, word, depth);
        } else if (depth + 1 < word.length) {
            node.eq = insert(node.eq, word, depth + 1);
        } else {
            node.end = true;
        }
        return node;
    };

    for (const word of words) {
        root = insert(root, word, 0);
    }

    // Flatten to entities.
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const walk = (node: TNode, parentId: string | null): void => {
        const id = `n-${node.id}`;
        nodes.push({
            id,
            type: "node" as const,
            label: node.char,
            value: node.char,
            state: node.end ? "sorted" : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parentId ?? "root" },
        });
        const link = (child: TNode | null, kind: string): void => {
            if (child) {
                edges.push({
                    id: `e-${node.id}-${child.id}`,
                    sourceId: id,
                    targetId: `n-${child.id}`,
                    label: kind,
                    state: kind === "EQ" ? "path" : kind === "LT" ? "active" : "highlight",
                    directed: true,
                });
                walk(child, id);
            }
        };
        link(node.lt, "LT");
        link(node.eq, "EQ");
        link(node.gt, "GT");
    };
    if (root) {
        walk(root, null);
    }

    // Frame 0: the TST.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Ternary search trie for [${words.join(", ")}] – searching "${search}".`,
        codeLineNumber: 0,
        layout: "tree",
        meta: { words: words.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Insert every word by comparing each character with the node splitter.`,
        codeLineNumber: 1,
        layout: "tree",
        meta: { words: words.length },
    };
    step += 1;

    // Search the TST.
    let node = root;
    let depth = 0;
    let found = true;
    const matchedChars: string[] = [];

    while (node && depth < search.length) {
        const char = search[depth] as string;
        if (char < node.char) {
            node = node.lt;
        } else if (char > node.char) {
            node = node.gt;
        } else {
            matchedChars.push(char);
            depth += 1;
            if (depth < search.length) {
                node = node.eq;
            } else {
                found = node.end;
                break;
            }
        }

        yield {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description: `Matched so far: "${matchedChars.join("")}".`,
            codeLineNumber: 2,
            layout: "tree",
            meta: { words: words.length },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Advanced ${matchedChars.length} character(s) on middle moves: "${matchedChars.join("")}".`,
        codeLineNumber: 3,
        layout: "tree",
        meta: { words: words.length },
    };
    step += 1;
    const terminals = nodes.filter((n) => n.state === "sorted").length;
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Mark the terminal node when the whole word is consumed: ${terminals} terminal(s).`,
        codeLineNumber: 4,
        layout: "tree",
        meta: { words: words.length },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Search follows the same three-way comparisons for "${search}".`,
        codeLineNumber: 5,
        layout: "tree",
        meta: { words: words.length, found },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: found
            ? `Done: "${search}" found in the TST.`
            : `Done: "${search}" is not present (or only a prefix).`,
        codeLineNumber: 6,
        layout: "tree",
        meta: { words: words.length, found },
    };
}

/** The Ternary Search Trie module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A ternary search trie stores each character at a node with three children: less, equal, and greater. A search compares the character and branches left, right, or down, combining trie character routing with BST three-way comparison.",
        invariants: [
            "Characters in a left subtree are smaller and in a right subtree larger.",
            "The equal child handles a matching character and advances to the next position.",
            "A terminal marker ends each word.",
        ],
        correctness:
            "Three-way comparison routes a character to the only subtree that can contain a match, just as a BST does, and following equal children advances through the word. A word is present exactly when all its characters are consumed at a terminal node.",
        complexityRationale:
            "Each character comparison costs O(log n) in the number of nodes at that position, so a word of length L takes O(L + log n). Space is three pointers per node, O(total characters).",
        uses: [
            "Memory-efficient autocomplete dictionaries",
            "Spell checkers",
            "String symbol tables when a full-alphabet trie is too large",
        ],
        references: [
            "Bentley and Sedgewick, Fast Algorithms for Sorting and Searching Strings, SODA 1997",
            "Sedgewick and Wayne, Algorithms, 4th Edition, Section 5.2",
        ],
        workedExample:
            "Words cat, car, cup, dog share a root splitting c from d; searching car compares c, then a, then r and reaches a terminal marker, while a mismatched branch reports absence.",
    },
    id: "ternary-search-trie",
    name: "Ternary Search Trie",
    category: "data-structures",
    complexity: { time: "O(L + log n)", space: "O(total chars)" },
    defaultInput: { words: ["cat", "car", "cup", "dog"], search: "car" },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty ternary trie with no character nodes",
        "insert word: compare each character with the node splitter",
        "go left on smaller, right on larger, middle on equal",
        "advance to the next character only on middle moves",
        "mark the terminal node when the whole word is consumed",
        "search follows the same three-way comparisons",
        "done: words are stored by character splits and the search verdict holds",
    ],
};

export default module;
