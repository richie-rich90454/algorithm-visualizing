/**
 * sethi-ullman-register-numbering.ts - Sethi-Ullman register numbering.
 *
 * Number the nodes of an expression tree with the fewest registers needed to
 * evaluate it without spilling. A leaf needs one register. For an internal
 * node with children needing r1 >= r2 registers:
 *
 *   need = r1 + 1   when r1 == r2   (one result must wait while the other runs)
 *   need = r1       when r1 >  r2   (the needier child runs first)
 *
 * Evaluating the needier child first lets the second child reuse its
 * registers, which is exactly the Sethi-Ullman heuristic.
 *
 * Time O(n), space O(n) for the tree and the per-node numbers.
 */
import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "../tree/tree-util";

type Input = { parentMap?: Record<string, string | null>; ids?: string[] };

function childrenOf(parentMap: Map<string, string | null>, ids: string[]): Map<string, string[]> {
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const [child, parent] of parentMap) {
        if (parent && children.has(parent)) {
            children.get(parent)?.push(child);
        }
    }
    return children;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C", H: "D", I: "D" },
        ),
    );
    const ids = (
        Array.isArray(task.ids) ? task.ids : ["A", "B", "C", "D", "E", "F", "G", "H", "I"]
    ).slice(0, 100);

    const children = childrenOf(parentMap, ids);
    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const root = ids.find((id) => !parentMap.has(id)) ?? ids[0] ?? "A";

    const need = new Map<string, number>();
    const order: string[] = [];
    const walked = new Set<string>();
    const postorder = (node: string): void => {
        if (walked.has(node)) return;
        walked.add(node);
        for (const kid of children.get(node) ?? []) postorder(kid);
        order.push(node);
    };
    postorder(root);

    let step = 0;
    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, number | string>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((n): VisualEntity => ({ ...n, metadata: { ...n.metadata } })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: { ...meta },
    });

    yield snapshot(0, "Expression tree ready: every leaf starts with one register.", { root });
    yield snapshot(1, "Post-order visit numbers each child before its parent.", {
        order: order.join(" "),
    });

    for (const node of order) {
        const entity = nodeById.get(`node-${node}`);
        const kids = children.get(node) ?? [];
        if (kids.length === 0) {
            need.set(node, 1);
            if (entity) {
                entity.state = "visited";
                entity.label = `${node}:1`;
            }
            yield snapshot(0, `Leaf ${node} needs one register.`, { node, need: 1 });
            continue;
        }

        const values = kids.map((kid) => need.get(kid) ?? 0).sort((a, b) => b - a);
        const first = values[0] ?? 1;
        const second = values[1] ?? 0;
        if (entity) entity.state = "comparing";
        yield snapshot(2, `${node}: child register needs are ${values.join(", ")}.`, {
            node,
            first,
            second,
        });

        // Holding t-1 earlier results while the t-th child runs costs r_t + t - 1.
        const result = values.reduce((acc, r, index) => Math.max(acc, r + index), 0);
        need.set(node, result);
        if (entity) {
            entity.state = "visited";
            entity.label = `${node}:${result}`;
        }
        yield snapshot(
            first === second ? 3 : 4,
            first === second
                ? `${node}: equal needs ${first} and ${second}, so it needs ${result}.`
                : `${node}: needs differ (${first} vs ${second}), so ${result} suffice.`,
            { node, need: result },
        );

        const evalOrder = [...kids].sort((a, b) => (need.get(b) ?? 0) - (need.get(a) ?? 0));
        yield snapshot(
            5,
            `${node}: evaluate ${evalOrder.join(" then ")} so registers are reused.`,
            {
                node,
                firstChild: evalOrder[0] ?? "",
            },
        );
    }

    const rootEntity = nodeById.get(`node-${root}`);
    if (rootEntity) rootEntity.state = "sorted";
    const registers = need.get(root) ?? 0;
    yield snapshot(6, `Root ${root} needs ${registers} registers.`, { root, registers });
}

const module: AlgorithmModule = {
    id: "sethi-ullman-register-numbering",
    name: "Sethi-Ullman Register Numbering",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C", H: "D", I: "D" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H", "I"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "set up the expression tree and treat every leaf as needing one register",
        "process nodes in post-order so each child is numbered before its parent",
        "for the current node, read the register needs of its children",
        "if the two largest needs are equal, the node needs one more register",
        "otherwise the node needs only the larger child need",
        "evaluate the needier child first so its registers can be reused",
        "report the root's need as the minimum register count",
    ],
    education: {
        intuition:
            "To evaluate an expression tree without spilling, keep every intermediate result in a register. A leaf needs one register. When a node has two children, the child that needs more registers must be evaluated first and its result held while the other child runs. If both children need the same number, one extra register is needed to hold the first result. Otherwise the larger requirement dominates. This bottom-up count is the Ershov number, and the Sethi-Ullman algorithm uses it to pick an evaluation order.",
        invariants: [
            "need[v] is the minimum registers required to evaluate the subtree rooted at v.",
            "A leaf always has need 1.",
            "For a node with child needs r1 >= r2, need is r1 when r1 > r2 and r1 + 1 when r1 == r2.",
            "The chosen evaluation order always evaluates the needier child first.",
        ],
        correctness:
            "Evaluate the needier child first; it occupies r1 registers at its peak. While it finishes, its single result stays in one register, and the other child can use the remaining r1 - 1 registers if r1 > r2 (since r2 <= r1 - 1), or r1 registers if r1 == r2 (needing one extra). No order can do better because the two child results must coexist momentarily, and the needier child alone forces r1 registers. Induction on the tree proves the recurrence is both achievable and optimal.",
        complexityRationale:
            "Each node is visited once in the post-order traversal and does a constant amount of work apart from sorting its children, which is bounded by the tree size. The tree, the need map, and the evaluation order each use O(n) space.",
        uses: [
            "Register allocation during code generation for expression trees",
            "Minimizing stack depth when evaluating arithmetic expressions",
            "Teaching the Ershov number and optimal evaluation order",
        ],
        references: [
            "Sethi and Ullman, The generation of optimal code for arithmetic expressions, Journal of the ACM, 1970",
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, Chapter 8",
        ],
        workedExample:
            "For A(B(D(H,I),E),C(F,G)): H and I are leaves needing 1, so D needs 2. E needs 1, so B needs 2 (needs differ). F and G need 1, so C needs 2. A's children both need 2, so A needs 3. The order H, I, D, E, B, F, G, C, A never exceeds 3 live registers.",
    },
};

export default module;
