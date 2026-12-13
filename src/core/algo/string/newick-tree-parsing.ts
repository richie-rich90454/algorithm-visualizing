/**
 * newick-tree-parsing.ts - Recursive-descent parser for Newick trees.
 *
 * Newick is the compact text notation used for phylogenetic trees:
 * `(A:0.1,B:0.2,(C:0.3,D:0.4)E:0.5)F;` says that the root F has three
 * children (A, B, and E) and that E has two children of its own. A label
 * names a node, a colon introduces its branch length, commas separate
 * siblings, parentheses nest subtrees, and the final semicolon ends the tree.
 *
 * Time:  O(n)
 * Space: O(d) recursion depth plus the parsed tree
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One node of a parsed Newick tree. */
interface NewickNode {
    label: string;
    length: number | null;
    children: NewickNode[];
}

/** Count nodes, leaves, and the maximum depth of a tree. */
function stats(root: NewickNode): { nodes: number; leaves: number; depth: number } {
    let nodes = 0;
    let leaves = 0;
    let depth = 0;
    const walk = (node: NewickNode, level: number): void => {
        nodes += 1;
        depth = Math.max(depth, level);
        if (node.children.length === 0) {
            leaves += 1;
        }
        for (const child of node.children) {
            walk(child, level + 1);
        }
    };
    walk(root, 0);
    return { nodes, leaves, depth };
}

/** Serialize a tree back to Newick text, without the trailing semicolon. */
function serialize(node: NewickNode): string {
    const children = node.children.map(serialize).join(",");
    const body = node.children.length > 0 ? `(${children})${node.label}` : node.label;
    return node.length === null ? body : `${body}:${node.length}`;
}

/** Turn the current tree into drawable node entities for the tree layout. */
function makeNodes(root: NewickNode, activeDepth: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    let counter = 0;
    const walk = (node: NewickNode, parentId: string | null, depth: number): void => {
        const id = `node-${counter}`;
        counter += 1;
        const state: EntityState =
            node.children.length === 0
                ? "sorted"
                : depth === activeDepth
                  ? "comparing"
                  : "visited";
        entities.push({
            id,
            type: "node",
            label: node.label || "(internal)",
            value: node.length ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parentId ?? "root", depth, length: node.length ?? 0 },
        });
        for (const child of node.children) {
            walk(child, id, depth + 1);
        }
    };
    walk(root, null, 0);
    return entities;
}

/** The Newick parser generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = (
        typeof task.text === "string" ? task.text : "(A:0.1,B:0.2,(C:0.3,D:0.4)E:0.5)F;"
    ).slice(0, 240);
    const n = text.length;

    let cursor = 0;
    let step = 0;
    let activeDepth = 0;
    const root: NewickNode = { label: "", length: null, children: [] };

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const counts = stats(root);
        return {
            stepNumber: step++,
            entities: makeNodes(root, activeDepth),
            edges: [],
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                index: cursor,
                nodes: counts.nodes,
                leaves: counts.leaves,
                depth: counts.depth,
                newick: serialize(root),
                ...extra,
            },
        };
    };

    yield frame(0, "Start at the root and parse one subtree from the Newick text.");

    /** Parse one subtree into `parent`, reading from the shared cursor. */
    function* parseInto(parent: NewickNode, depth: number): Generator<VisualFrame, void, unknown> {
        activeDepth = depth;
        if (text[cursor] === "(") {
            cursor += 1;
            yield frame(1, `Open an internal node at depth ${depth}.`, { depth });
            while (true) {
                const child: NewickNode = { label: "", length: null, children: [] };
                parent.children.push(child);
                yield* parseInto(child, depth + 1);
                if (text[cursor] === ",") {
                    cursor += 1;
                    yield frame(4, "A comma finishes this child and starts the next sibling.", {
                        depth,
                    });
                    continue;
                }
                break;
            }
            if (text[cursor] === ")") {
                cursor += 1;
            }
            yield frame(5, `Close the internal node at depth ${depth} and return to its parent.`, {
                depth,
            });
        }

        let label = "";
        while (cursor < n && !",():;".includes(text[cursor] as string)) {
            label += text[cursor] as string;
            cursor += 1;
        }
        if (label !== "") {
            parent.label = label;
            yield frame(2, `Read the node label "${label}".`, { label, depth });
        }

        if (text[cursor] === ":") {
            cursor += 1;
            let digits = "";
            while (cursor < n && /[0-9eE+\-.]/.test(text[cursor] as string)) {
                digits += text[cursor] as string;
                cursor += 1;
            }
            const length = Number(digits);
            parent.length = Number.isFinite(length) ? length : null;
            yield frame(3, `Read the branch length ${parent.length ?? "?"} after the colon.`, {
                length: parent.length ?? 0,
                depth,
            });
        }
    }

    yield* parseInto(root, 0);

    if (text[cursor] === ";") {
        cursor += 1;
    }

    const counts = stats(root);
    yield frame(
        6,
        `Done: parsed ${counts.nodes} node(s) with ${counts.leaves} leaf/leaves and depth ${counts.depth}.`,
        { final: true },
    );
}

/** The Newick parser module. */
const module: AlgorithmModule = {
    id: "newick-tree-parsing",
    name: "Newick Tree Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "(A:0.1,B:0.2,(C:0.3,D:0.4)E:0.5)F;" },
    visualType: "tree",
    run,
    pseudocode: [
        "start at the root and parse one subtree",
        "on ( : open an internal node and parse its children",
        "read a leaf or internal label",
        "after : read the branch length",
        "on , : finish the child and parse the next sibling",
        "on ) : close the node and return to the parent",
        "on ; : finish the root and report the tree",
    ],
    education: {
        intuition:
            "A Newick string is a tree written as nested parentheses. Each pair of parentheses introduces an internal node, the items between them are its children, and commas separate siblings. Labels and optional branch lengths attach to any node, so a single left-to-right scan with recursion reconstructs the whole hierarchy.",
        invariants: [
            "Every subtree already parsed is attached exactly once to its parent.",
            "The cursor always points at the first character not yet consumed.",
            "Recursion depth equals the depth of the node currently being built.",
        ],
        correctness:
            "The parser consumes one subtree per call. An opening parenthesis recursively consumes exactly its children up to the matching closing parenthesis, while a label and an optional length are read greedily until a delimiter. By induction on the input, each call returns the subtree spelled by its span, and the top-level call returns the whole tree.",
        complexityRationale:
            "Every character is inspected once, either as a delimiter or as part of a label or length, so the total work is linear in the input size. The recursion stack holds one entry per open parenthesis, which is O(d) for tree depth d, and the parsed tree stores O(n) nodes and labels.",
        uses: [
            "Reading phylogenetic trees from treebase and MrBayes output",
            "Interchanging trees between bioinformatics tools",
            "Compact representation of hierarchical clusters",
        ],
        references: [
            "Felsenstein, The Newick tree format, 1986",
            "Olsen, Newick notation and phylogenetic data interchange",
        ],
        workedExample:
            "For (A:0.1,B:0.2,(C:0.3,D:0.4)E:0.5)F; the parser opens the root, reads leaf A with length 0.1, reads leaf B with length 0.2, then opens a nested node, reads C and D, closes it, labels it E with length 0.5, closes the root, labels it F, and stops at the semicolon.",
    },
};

export default module;
