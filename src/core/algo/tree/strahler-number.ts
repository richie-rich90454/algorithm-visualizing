/**
 * strahler-number.ts – Strahler Number (Register Pressure of a Tree)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Strahler number of a rooted tree measures how many registers are needed
 * to evaluate it bottom-up without spilling. Leaves get 1. An internal node
 * looks at the largest value among its children:
 *
 *   - if exactly one child attains that maximum, the node inherits it;
 *   - if two or more children attain it, the node needs one more register,
 *     so its value is the maximum plus one.
 *
 * The root's number is the number of registers for the whole expression, and
 * the same quantity is known as the Horton-Strahler number of a river network.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V) – one post-order pass
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being evaluated is YELLOW (comparing).
 *   - Its children are BLUE (active) while their values are read.
 *   - Nodes that received the maximum-plus-one bump turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The value never decreases from child to parent.
 *   - A binary tree's Strahler number is the height of its "register spine".
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface StrahlerTask {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

/**
 * The Strahler Number generator.
 *
 * @param input `{ parentMap, ids }` – child→parent map plus ordered ids.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as StrahlerTask | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "G",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    const children = new Map<string, string[]>();
    for (const id of ids) {
        children.set(id, []);
    }
    let root = ids[0] ?? "A";
    for (const [child, parent] of parentMap) {
        if (parent === null) {
            root = child;
        } else if (children.has(parent)) {
            children.get(parent)?.push(child);
        }
    }

    // Iterative post-order: children are finished before their parent.
    const postorder: string[] = [];
    const seen = new Set<string>();
    const stack: Array<{ id: string; expanded: boolean }> = [{ id: root, expanded: false }];
    while (stack.length > 0) {
        const entry = stack.pop();
        if (!entry) {
            continue;
        }
        if (entry.expanded) {
            postorder.push(entry.id);
            continue;
        }
        if (seen.has(entry.id)) {
            continue;
        }
        seen.add(entry.id);
        stack.push({ id: entry.id, expanded: true });
        const kids = children.get(entry.id) ?? [];
        for (let i = kids.length - 1; i >= 0; i -= 1) {
            stack.push({ id: kids[i] ?? "", expanded: false });
        }
    }

    let step = 0;

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: "Strahler number – post-order evaluation starts at the leaves.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { nodes: ids.length },
    };
    step += 1;

    const value = new Map<string, number>();
    const buildFrame = (
        message: string,
        line: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "tree",
        meta: { step, ...extra },
    });

    for (const [index, id] of postorder.entries()) {
        for (const node of nodes) {
            node.state = value.has(node.label) ? "visited" : "unvisited";
        }
        const self = nodeById.get(`node-${id}`);
        if (self) {
            self.state = "comparing";
        }
        const kids = children.get(id) ?? [];
        let max = 0;
        let count = 0;
        for (const kid of kids) {
            const kidNode = nodeById.get(`node-${kid}`);
            if (kidNode) {
                kidNode.state = "active";
            }
            const v = value.get(kid) ?? 1;
            if (v > max) {
                max = v;
                count = 1;
            } else if (v === max) {
                count += 1;
            }
        }

        let result: number;
        if (kids.length === 0) {
            result = 1;
        } else if (count >= 2) {
            result = max + 1;
        } else {
            result = max;
        }
        value.set(id, result);

        if (self) {
            self.label = `${id} (${result})`;
            self.state = count >= 2 && kids.length > 0 ? "sorted" : "active";
        }

        const reason =
            kids.length === 0
                ? `leaf ${id} gets value 1`
                : count >= 2
                  ? `${count} children tie at ${max}, so ${id} needs one more register: ${result}`
                  : `only one child reaches ${max}, so ${id} inherits ${result}`;
        yield buildFrame(`Processed ${id}: ${reason}.`, 1 + (index % 3), {
            node: id,
            value: result,
        });
        step += 1;
    }

    for (const node of nodes) {
        node.state = "sorted";
    }

    const strahler: Record<string, number> = {};
    for (const id of ids) {
        strahler[id] = value.get(id) ?? 0;
    }
    const rootValue = value.get(root) ?? 0;

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done – the root ${root} needs ${rootValue} register${rootValue === 1 ? "" : "s"}.`,
        codeLineNumber: 4,
        layout: "tree",
        meta: {
            root,
            rootStrahler: rootValue,
            strahler,
        },
    };
}

/** The Strahler Number module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Evaluate an expression tree bottom-up. A leaf needs one register. A node reads its children's values: when a single child dominates, the node reuses that child's register, but when two children need the same maximum, the node must hold both results at once and therefore needs one extra register.",
        invariants: [
            "Every node's value is at least the value of each of its children.",
            "A node's value equals the maximum child value, plus one exactly when that maximum is attained at least twice.",
            "The root value is the minimum number of registers for a bottom-up evaluation.",
        ],
        correctness:
            "The post-order guarantees children are finished first. If only one child attains the maximum, the parent can evaluate that child first, keep its result in the top register, and reuse the same register for every other child, so it needs no extra register. If two children attain the maximum, both results must coexist while they are combined, which forces one additional register; the same argument recursively gives the lower bound. Hence the computed value is exactly the register requirement.",
        complexityRationale:
            "Each node is pushed and popped once and each child list is scanned once, so the traversal is linear in vertices and edges. The value table and the explicit stack each hold at most one entry per node, giving O(V) space.",
        uses: [
            "Register allocation for expression trees in compilers",
            "Horton-Strahler ordering of river networks",
            "Parallel evaluation depth and work analysis",
            "Balancing and parsing hierarchies",
        ],
        references: [
            'A. N. Strahler, "Hypsometric (area-altitude) analysis of erosional topology", Geological Society of America Bulletin, 1952',
            'R. E. Horton, "Erosional development of streams", Geological Society of America Bulletin, 1945',
            "S. L. Sethi and R. Sethi, compilers notes on tree register numbers",
        ],
        workedExample:
            "For the tree A with children B and C, B has children D and E, and E has child G. Leaves D, G and C are 1. E has one child at 1, so E is 1. B has two children both at 1, so B becomes 2. A has children B=2 and C=1, a single maximum, so A is 2: two registers suffice. If C were also 2, then A would need 3.",
    },
    id: "strahler-number",
    name: "Strahler Number (Register Allocation)",
    category: "tree",
    complexity: { time: "O(V)", space: "O(V)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "compute a post-order listing of the rooted tree",
        "for each node v in post-order: m = maximum value among children",
        "if two or more children equal m set value(v) = m + 1",
        "else set value(v) = m (a leaf is 1)",
        "report value(root) as the register requirement",
    ],
};

export default module;
