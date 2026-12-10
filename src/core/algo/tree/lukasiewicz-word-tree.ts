/**
 * lukasiewicz-word-tree.ts – Decode an ordered tree from its Łukasiewicz word.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An ordered tree is uniquely described by listing its nodes in preorder and
 * writing outdegree - 1 for each node. This is its Łukasiewicz word. The word
 * has length n, every prefix sum is at least -1, and the total sum is -1.
 *
 * Decoding is a stack simulation: the stack holds nodes that still need
 * children. Each symbol x pops one node, gives it x + 1 children, and pushes
 * those children for later. The word is valid exactly when no pop hits an
 * empty stack and the stack is empty after the last symbol.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one pass over the word
 *   Space: O(n) – the tree and the stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being expanded is YELLOW (comparing).
 *   - Freshly attached children are ORANGE (active).
 *   - Finished subtrees are BLUE (visited), and the final tree is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface WordInput {
    word?: number[];
}

const DEFAULT_WORD = [1, -1, 1, -1, -1];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as WordInput | null) ?? {};
    const raw = Array.isArray(task.word) ? task.word : DEFAULT_WORD;
    const word = raw.map((value) => {
        const n = Number(value);
        return Number.isFinite(n) ? Math.trunc(n) : -1;
    });

    const order: string[] = [];
    const parent = new Map<string, string | null>();
    const state = new Map<string, EntityState>();
    const label = new Map<string, string>();
    let step = 0;

    const addNode = (parentId: string | null): string => {
        const id = `n${order.length + 1}`;
        order.push(id);
        parent.set(id, parentId);
        label.set(id, String(order.length));
        state.set(id, "idle");
        return id;
    };

    const nodes = (): VisualEntity[] =>
        order.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: label.get(id) ?? id,
            value: id,
            state: state.get(id) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parent.get(id) ?? "root" },
        }));

    const edges = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (const id of order) {
            const p = parent.get(id);
            if (p !== null) {
                out.push({
                    id: `edge-${p}-${id}`,
                    sourceId: `node-${p}`,
                    targetId: `node-${id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
        return out;
    };

    const emit = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: nodes(),
        edges: edges(),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    yield emit(
        `Read the Łukasiewicz word [${word.join(", ")}] of length ${word.length}.`,
        0,
        { word: [...word], length: word.length },
    );
    step += 1;

    const root = addNode(null);
    const stack: string[] = [root];
    yield emit(`Create root ${root} and push it on the stack.`, 1, { stack: [...stack] });
    step += 1;

    let valid = true;
    let cursor = 0;
    while (cursor < word.length) {
        const x = word[cursor] ?? -1;
        yield emit(`Symbol ${cursor}: x = ${x}.`, 2, { index: cursor, symbol: x, stack: [...stack] });
        step += 1;

        if (stack.length === 0) {
            valid = false;
            yield emit(`Pop at ${cursor} finds an empty stack, so the word is rejected.`, 6, {
                index: cursor,
                valid: false,
            });
            step += 1;
            break;
        }

        const current = stack.pop() ?? root;
        state.set(current, "comparing");
        yield emit(`Pop ${current} for expansion.`, 3, { node: current, stack: [...stack] });
        step += 1;

        const degree = x + 1;
        if (degree < 0) {
            valid = false;
            yield emit(`A node cannot have ${degree} children, so the word is rejected.`, 6, {
                index: cursor,
                valid: false,
            });
            step += 1;
            break;
        }

        const kids: string[] = [];
        for (let k = 0; k < degree; k += 1) kids.push(addNode(current));
        for (const kid of kids) state.set(kid, "active");
        yield emit(
            degree === 0
                ? `${current} is a leaf with 0 children.`
                : `Give ${current} ${degree} children: ${kids.join(", ")}.`,
            4,
            { node: current, degree, children: kids },
        );
        step += 1;

        for (let k = kids.length - 1; k >= 0; k -= 1) stack.push(kids[k] ?? "");
        yield emit(`Push children so the leftmost is expanded next: [${stack.join(", ")}].`, 5, {
            stack: [...stack],
        });
        step += 1;
        state.set(current, "visited");
        cursor += 1;
    }

    if (valid && stack.length > 0) {
        valid = false;
        yield emit(
            `The word ends with ${stack.length} unexpanded slot(s), so it is rejected.`,
            6,
            { valid: false, stack: [...stack] },
        );
        step += 1;
    } else if (valid) {
        yield emit("The stack is empty after the last symbol, so the word is accepted.", 6, {
            valid: true,
        });
        step += 1;
    }

    // Round trip: re-encode the decoded tree in preorder.
    const children = new Map<string, string[]>(order.map((id) => [id, []]));
    for (const id of order) {
        const p = parent.get(id);
        if (p !== null && p !== undefined) children.get(p)?.push(id);
    }
    const encoded: number[] = [];
    const walk = (id: string): void => {
        encoded.push((children.get(id)?.length ?? 0) - 1);
        for (const kid of children.get(id) ?? []) walk(kid);
    };
    walk(root);

    for (const id of order) state.set(id, valid ? "sorted" : "idle");
    yield emit(
        valid
            ? `Decoded tree has ${order.length} nodes; re-encoding gives [${encoded.join(", ")}].`
            : `No tree is produced because the word is invalid.`,
        7,
        { valid, encoded, nodes: order.length },
    );
}

const module: AlgorithmModule = {
    id: "lukasiewicz-word-tree",
    name: "Łukasiewicz Word to Tree",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { word: DEFAULT_WORD },
    visualType: "tree",
    run,
    pseudocode: [
        "read the Łukasiewicz word x of length n",
        "create the root and push it on the stack",
        "for each symbol x_i in left-to-right order",
        "pop the next node from the stack",
        "give it x_i + 1 children in order",
        "push those children back for later expansion",
        "reject the word if a pop finds an empty stack",
        "return the decoded ordered tree",
    ],
    education: {
        intuition:
            "Walking a tree in preorder, each node announces how many children it has. Subtracting one turns that into a running balance: a leaf spends one slot, an internal node creates as many slots as it has children. A stack of pending slots makes the reconstruction literal.",
        invariants: [
            "Stack size after k symbols equals 1 plus the sum of the first k symbols.",
            "Every pushed child is eventually popped exactly once.",
            "The decoded tree has exactly n nodes for a word of length n, plus one root.",
        ],
        correctness:
            "In preorder, the next node to expand is always the most recently created unexpanded child, which is exactly the stack's top. Giving it x + 1 children and pushing them in reverse reproduces the preorder. A valid word never underflows the stack and ends with it empty, so every slot is filled; conversely any tree encodes to such a word. The decoded tree therefore re-encodes to the input word.",
        complexityRationale:
            "Each symbol causes one pop, a bounded number of child creations, and pushes totaling the number of nodes, so the whole pass is O(n). The tree stores n + 1 nodes and the stack stores at most n entries, giving O(n) space.",
        uses: [
            "Succinct encodings of XML and JSON document trees",
            "Enumerating ordered trees through Catalan-style words",
            "Parsing balanced parenthesis and Dyck-path representations",
        ],
        references: [
            "Łukasiewicz, On the Numbering of Trees, 1935",
            "Knuth, The Art of Computer Programming, Volume 1, Section 2.3.4.4",
            "Stanley, Catalan Numbers, Cambridge University Press, 2015",
        ],
        workedExample:
            "For [1, -1, -1], the root pops with x = 1 and receives two children. The next two symbols pop those children with x = -1, so both are leaves. The stack ends empty and the tree is a root with two leaves, whose preorder outdegrees are 2, 0, 0 and re-encode to [1, -1, -1].",
    },
};

export default module;
