/**
 * sgf-parsing.ts - Parsing Smart Game Format (SGF) records.
 *
 * SGF is a tiny recursive language used for Go, chess variants, and other
 * turn-based games. A collection is a sequence of game trees, each wrapped in
 * parentheses. Inside a tree, semicolons start nodes and a node holds
 * properties such as B[ee] or SZ[9]. Property values sit in brackets and may
 * contain escaped brackets, so a stack of open trees plus a current node is
 * all the state the parser needs.
 *
 *   Time:  O(n) for n characters of input
 *   Space: O(n) for the parsed nodes and properties
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SgfProperty {
    id: string;
    values: string[];
}

interface SgfNode {
    depth: number;
    properties: SgfProperty[];
}

function unescape(value: string): string {
    return value.replace(/\\([\s\S])/g, "$1");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sgf?: string } | null) ?? {};
    const text =
        typeof task.sgf === "string"
            ? task.sgf
            : "(;GM[1]FF[4]SZ[9]C[main line\\]note];B[ee];W[gc](;B[dd])(;B[cd];W[de]))";

    const nodes: SgfNode[] = [];
    const stack: SgfNode[][] = [];
    let current: SgfNode | null = null;
    let lastProperty = "";
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, string | number | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const perDepth = new Map<number, number>();
        nodes.forEach((node, index) => {
            const col = perDepth.get(node.depth) ?? 0;
            perDepth.set(node.depth, col + 1);
            const label = node.properties.map((property) => `${property.id}=${property.values.join(",")}`).join(" ");
            entities.push({
                id: `node-${index}`,
                type: "cell",
                label: label.length > 0 ? label : ";",
                value: label,
                state: (index === nodes.length - 1 ? "active" : "sorted") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: node.depth, col },
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                nodes: nodes.length,
                properties: nodes.reduce((sum, node) => sum + node.properties.length, 0),
                depth: stack.length,
                lastProperty,
                propertyList: nodes.flatMap((node) =>
                    node.properties.map((property) => `${property.id}=${property.values.join(",")}`),
                ),
                ...extra,
            },
        };
    };

    yield frame("Start with an empty stack of game trees.", 0);
    step += 1;
    yield frame("Scan the SGF text character by character.", 1);
    step += 1;

    let i = 0;
    while (i < text.length) {
        const ch = text[i] ?? "";
        if (/\s/.test(ch)) {
            i += 1;
            continue;
        }

        if (ch === "(") {
            stack.push([]);
            current = null;
            yield frame(`Open a game tree at depth ${stack.length}.`, 2);
            step += 1;
            i += 1;
            continue;
        }

        if (ch === ")") {
            stack.pop();
            current = null;
            yield frame(`Close the game tree; depth is now ${stack.length}.`, 7);
            step += 1;
            i += 1;
            continue;
        }

        if (ch === ";") {
            current = { depth: Math.max(0, stack.length - 1), properties: [] };
            nodes.push(current);
            yield frame(`Start node ${nodes.length} at depth ${current.depth}.`, 3);
            step += 1;
            i += 1;
            continue;
        }

        if (/[A-Z]/.test(ch)) {
            let j = i;
            while (j < text.length && /[A-Z]/.test(text[j] ?? "")) j += 1;
            const id = text.slice(i, j);
            lastProperty = id;
            yield frame(`Read the property identifier ${id}.`, 4);
            step += 1;

            const values: string[] = [];
            while (j < text.length && (text[j] ?? "") === "[") {
                let k = j + 1;
                let value = "";
                while (k < text.length && (text[k] ?? "") !== "]") {
                    if ((text[k] ?? "") === "\\" && k + 1 < text.length) {
                        value += (text[k] ?? "") + (text[k + 1] ?? "");
                        k += 2;
                    } else {
                        value += text[k] ?? "";
                        k += 1;
                    }
                }
                values.push(unescape(value));
                yield frame(`Read value "${unescape(value)}".`, 5);
                step += 1;
                j = k + 1;
            }

            if (current) {
                current.properties.push({ id, values });
                yield frame(`Attach ${id} with ${values.length} value(s) to the node.`, 6);
                step += 1;
            } else {
                yield frame(`${id} has no node to attach to, so skip it.`, 6);
                step += 1;
            }
            i = j;
            continue;
        }

        i += 1;
    }

    yield frame("The input is exhausted.", 8);
    step += 1;
    yield frame(`Done: ${nodes.length} node(s) in ${stack.length === 0 ? "a closed" : "an open"} collection.`, 9);
}

const module: AlgorithmModule = {
    id: "sgf-parsing",
    name: "SGF Game Tree Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        sgf: "(;GM[1]FF[4]SZ[9]C[main line\\]note];B[ee];W[gc](;B[dd])(;B[cd];W[de]))",
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start a stack of open game trees",
        "read the next character",
        "on '(' push a new tree frame",
        "on ';' start a new node",
        "on an uppercase letter read a property identifier",
        "read each bracketed value, honoring backslash escapes",
        "attach the property to the current node",
        "on ')' pop the tree frame",
        "repeat until the input ends",
        "done: the collection holds nested game trees",
    ],
    education: {
        intuition:
            "SGF is a miniature language: parentheses nest game trees, semicolons separate nodes, and nodes carry properties written as an identifier followed by bracketed values. Parsing it is just tracking how deep the parentheses are and which node is current, while a bracket reader handles the one tricky part, escaped characters inside values.",
        invariants: [
            "The stack depth equals the number of currently open game trees.",
            "Every node belongs to exactly one tree, recorded at the depth where it was created.",
            "A property value is read as one unit, so brackets inside escapes never close it early.",
        ],
        correctness:
            "The scan classifies each character by role. Parentheses push and pop the tree stack, semicolons create a node at the current depth, and an uppercase run is read together with all immediately following bracket groups, giving the property and its values. Because escaped characters are consumed in pairs, every value ends at its true closing bracket. The collected nodes therefore reproduce the structure of the input.",
        complexityRationale:
            "Each character is visited once, and property values are copied a constant number of times, so time is linear. The nodes and their values hold at most the input text, so space is O(n).",
        uses: [
            "Loading Go game records for review software",
            "Chess and other board-game databases that use SGF variants",
            "Teaching recursive-descent style parsing with a stack",
        ],
        references: [
            "Red Bean, SGF FF[4] specification",
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, parsing chapters",
        ],
        workedExample:
            "For '(;B[ee];W[gc])' the parser opens one tree, creates two nodes, attaches B with value ee and W with value gc, and closes the tree, so the result is two nodes at depths 0 and 0.",
    },
};

export default module;
