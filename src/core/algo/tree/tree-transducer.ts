/**
 * tree-transducer.ts - Top-Down Tree Transducer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A top-down tree transducer rewrites an input tree into an output tree while
 * walking it from the root. Each rule is keyed by a state and an input node
 * label, and says which output label to emit and which state to use for each
 * child. A rule with an empty output label is a splice: it emits no node and
 * simply passes its single child's result upward.
 *
 * The classic use is pushing negation to the leaves. Two states, positive and
 * negated, turn an arbitrary Boolean expression into negation normal form:
 * under negation AND becomes OR, OR becomes AND, and a double negation is
 * spliced away.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · r) - n input nodes and r rules per lookup
 *   Space: O(n) for the input tree and the output tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The output node just created is YELLOW (comparing).
 *   - Output nodes whose children are attached are GREEN (sorted).
 *   - Nodes not finished yet are GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every input node is visited exactly once, in pre-order.
 *   - A splice rule never adds a node to the output.
 *   - The output is a tree when the rules map each input child to one result.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface Rule {
    state: string;
    label: string;
    output: string;
    childStates: string[];
}

interface TreeSpec {
    parentMap: Record<string, string | null>;
    ids: string[];
    labels: Record<string, string>;
}

type Task = { tree?: TreeSpec; rules?: Rule[]; startState?: string };

const DEFAULT_TREE: TreeSpec = {
    parentMap: { A: null, B: "A", C: "A", D: "B", E: "C", F: "C" },
    ids: ["A", "B", "C", "D", "E", "F"],
    labels: { A: "and", B: "not", C: "or", D: "p", E: "q", F: "r" },
};

const DEFAULT_RULES: Rule[] = [
    { state: "positive", label: "and", output: "and", childStates: ["positive", "positive"] },
    { state: "negated", label: "and", output: "or", childStates: ["negated", "negated"] },
    { state: "positive", label: "or", output: "or", childStates: ["positive", "positive"] },
    { state: "negated", label: "or", output: "and", childStates: ["negated", "negated"] },
    { state: "positive", label: "not", output: "", childStates: ["negated"] },
    { state: "negated", label: "not", output: "", childStates: ["positive"] },
    { state: "positive", label: "p", output: "p", childStates: [] },
    { state: "negated", label: "p", output: "¬p", childStates: [] },
    { state: "positive", label: "q", output: "q", childStates: [] },
    { state: "negated", label: "q", output: "¬q", childStates: [] },
    { state: "positive", label: "r", output: "r", childStates: [] },
    { state: "negated", label: "r", output: "¬r", childStates: [] },
];

interface OutNode {
    id: string;
    label: string;
    parent: string | null;
    children: string[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const tree = task.tree ?? DEFAULT_TREE;
    const rules = task.rules ?? DEFAULT_RULES;
    const startState = task.startState ?? "positive";
    const labels = tree.labels;
    const ids = tree.ids;
    const parentMap = new Map<string, string | null>(Object.entries(tree.parentMap));
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id);
        if (parent && parent !== id && ids.includes(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id);
            return parent === null || parent === undefined || !ids.includes(parent);
        }) ?? ids[0];

    const outputNodes: OutNode[] = [];
    const finalized = new Set<string>();
    const applied = new Set<string>();
    let counter = 0;
    let step = 0;

    const byId = (id: string): OutNode | undefined => outputNodes.find((node) => node.id === id);

    const serialize = (id: string): string => {
        const node = byId(id);
        if (!node) {
            return "?";
        }
        return node.children.length > 0
            ? `${node.label}(${node.children.map(serialize).join(", ")})`
            : node.label;
    };

    const snapshot = (
        description: string,
        codeLineNumber: number,
        hot: string | null,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const parentOf = new Map<string, string | null>();
        for (const node of outputNodes) {
            parentOf.set(node.id, node.parent);
        }
        const outputIds = outputNodes.map((node) => node.id);
        return {
            stepNumber: step,
            entities: makeTreeNodes(parentOf, outputIds).map((entity) => {
                const id = entity.id.replace("node-", "");
                const state: EntityState =
                    hot === id ? "comparing" : finalized.has(id) ? "sorted" : "unvisited";
                return { ...entity, label: byId(id)?.label ?? id, state };
            }),
            edges: makeTreeEdges(parentOf, outputIds),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                inputNodes: ids.length,
                outputNodes: outputNodes.length,
                ...extra,
            },
        };
    };

    yield snapshot(
        `Read ${ids.length} input node(s), ${rules.length} rule(s), and start state ${startState}.`,
        0,
        null,
        { startState },
    );
    step += 1;

    if (ids.length === 0) {
        yield snapshot("The input tree is empty, so the output is empty.", 7, null, {
            outputExpression: "",
        });
        return;
    }

    function* apply(
        state: string,
        inputId: string,
    ): Generator<VisualFrame, string | null, unknown> {
        if (applied.has(inputId)) {
            yield snapshot(
                `Input node ${inputId} was already processed; stop to avoid a cycle.`,
                2,
                null,
                { inputNode: inputId, state },
            );
            step += 1;
            return null;
        }
        applied.add(inputId);
        const label = labels[inputId] ?? "?";
        yield snapshot(`Enter input node ${inputId} (${label}) in state ${state}.`, 1, null, {
            inputNode: inputId,
            state,
        });
        step += 1;

        const rule = rules.find(
            (candidate) => candidate.state === state && candidate.label === label,
        );
        if (!rule) {
            yield snapshot(
                `No rule for state ${state} and label ${label}; this branch stops.`,
                2,
                null,
                {
                    inputNode: inputId,
                    state,
                },
            );
            step += 1;
            return null;
        }
        yield snapshot(
            `Match ${state}: ${label} -> ${rule.output === "" ? "splice" : rule.output}.`,
            2,
            null,
            { inputNode: inputId, state, output: rule.output },
        );
        step += 1;

        let outId: string | null = null;
        if (rule.output !== "") {
            outId = `o${counter}`;
            counter += 1;
            outputNodes.push({ id: outId, label: rule.output, parent: null, children: [] });
            yield snapshot(`Create output node ${outId} labeled ${rule.output}.`, 3, outId, {
                inputNode: inputId,
                state,
            });
            step += 1;
        }

        const kids = children.get(inputId) ?? [];
        yield snapshot(
            `Recurse on ${kids.length} child(ren) with states [${rule.childStates.join(", ")}].`,
            4,
            null,
            { inputNode: inputId, state },
        );
        step += 1;

        const results: Array<string | null> = [];
        for (let i = 0; i < kids.length; i += 1) {
            const childState = rule.childStates[i] ?? state;
            results.push(yield* apply(childState, kids[i] as string));
        }

        if (rule.output === "") {
            const spliced = results[0] ?? null;
            yield snapshot(
                `Splice: return child result ${spliced ?? "none"} without adding a node.`,
                5,
                spliced,
                { inputNode: inputId, state },
            );
            step += 1;
            return spliced;
        }

        const attached: string[] = [];
        for (const result of results) {
            if (result !== null) {
                const attachedId: string = result;
                const child = byId(attachedId);
                if (child) {
                    child.parent = outId;
                    if (outId !== null) {
                        byId(outId)?.children.push(attachedId);
                    }
                    attached.push(attachedId);
                }
            }
        }
        finalized.add(outId as string);
        yield snapshot(`Attach ${attached.length} child result(s) under ${outId}.`, 6, outId, {
            inputNode: inputId,
            state,
        });
        step += 1;
        return outId;
    }

    yield* apply(startState, root as string);

    const roots = outputNodes.filter((node) => node.parent === null);
    const expression = roots.map((node) => serialize(node.id)).join("; ");
    yield snapshot(
        `Done: the output tree has ${outputNodes.length} node(s): ${expression || "empty"}.`,
        7,
        null,
        {
            outputExpression: expression,
            outputLabels: outputNodes.map((node) => node.label),
            outputParents: outputNodes.map((node) =>
                node.parent === null
                    ? -1
                    : outputNodes.findIndex((other) => other.id === node.parent),
            ),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Walk the input tree from the root carrying a state. At each node the state and the node's label choose a rule, which says what to emit and what state each child inherits. Some rules emit nothing and just pass the child's result through, which is how redundant nodes disappear.",
        invariants: [
            "Each input node is processed once with the state assigned by its parent's rule.",
            "Every emitted output node comes from exactly one non-splice rule.",
            "A splice rule returns exactly the result of its single child.",
        ],
        correctness:
            "Structural induction on the input tree shows that apply(state, node) returns the output tree prescribed by the rules for that state and subtree. A normal rule emits its output label and attaches the results of the children obtained with the prescribed states, which is exactly the rule's meaning. A splice rule returns the child result unchanged. Since the traversal is deterministic, every input node contributes exactly once and the assembled output is the unique result of the transduction.",
        complexityRationale:
            "Every input node causes one rule lookup that scans at most r rules, and each output node is created once, so the total work is O(n · r). The input adjacency and the output nodes each hold O(n) records.",
        uses: [
            "Compiler passes that translate or normalize syntax trees",
            "Pushing negation to leaves before SAT solving",
            "Formal language theory, where top-down transducers define tree transformations",
        ],
        references: [
            "Thatcher, Generalized sequential machine maps, Journal of Computer and System Sciences, 1970",
            "Comon et al., Tree Automata Techniques and Applications, 2007",
            "Gécseg and Steinby, Tree Automata, Akademiai Kiado, 1984",
        ],
        workedExample:
            'On the input and(not(p), or(q, r)) with start state "positive", the not node is spliced into state "negated" for p, producing the leaf ¬p. The or node stays or with positive children q and r. The output is and(¬p, or(q, r)).',
    },
    id: "tree-transducer",
    name: "Tree Transducer",
    category: "tree",
    complexity: { time: "O(n·r)", space: "O(n)" },
    defaultInput: { tree: DEFAULT_TREE, rules: DEFAULT_RULES, startState: "positive" },
    visualType: "tree",
    run,
    pseudocode: [
        "read the input tree, the start state, and the transducer rules",
        "process an input node in a given state",
        "look up the rule for that state and node label",
        "create the output node named by the rule",
        "recurse on each child with the rule's child state",
        "a splice rule returns the single child result without a new node",
        "attach the child results under the output node",
        "done: report the output tree",
    ],
};

export default module;
