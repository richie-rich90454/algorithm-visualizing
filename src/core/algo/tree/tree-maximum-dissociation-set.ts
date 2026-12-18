/**
 * tree-maximum-dissociation-set.ts - Largest Induced Subgraph of Degree <= 1
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dissociation set is a vertex subset whose induced subgraph has maximum
 * degree at most one: it is a disjoint union of isolated vertices and edges.
 * It generalizes both independent sets (degree 0) and induced matchings.
 *
 * Root the tree and keep three states per vertex:
 *
 *   f0[v] - v is not selected
 *   f1[v] - v is selected and no child is selected
 *   f2[v] - v is selected and exactly one child is selected
 *
 * A selected vertex can have at most one selected neighbor, which drives the
 * transitions. The answer is the best state at the root.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - constant work per vertex and child
 *   Space: O(n) for the three tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being processed is YELLOW (comparing).
 *   - Processed vertices are GREEN (sorted).
 *   - Chosen vertices are BLUE (path) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The dissociation number lies between the independence number and n.
 *   - A path on n vertices has dissociation number ceil(2n / 3).
 *   - A star with L leaves has dissociation number L.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

const NEG = -1_000_000;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { parentMap?: Record<string, string | null>; ids?: string[] } | null) ?? {};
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
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    let root = ids[0] ?? "";
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent === null) {
            root = id;
        } else {
            children.get(parent)?.push(id);
        }
    }
    const order: string[] = [];
    const stack: string[] = [root];
    const seen = new Set<string>();
    while (stack.length > 0) {
        const current = stack.pop() as string;
        if (seen.has(current)) continue;
        seen.add(current);
        order.push(current);
        for (const child of children.get(current) ?? []) {
            stack.push(child);
        }
    }
    order.reverse();

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    yield snap(`Root the tree at ${root} and process vertices bottom-up.`, 0, { root });
    yield snap(`Start the post-order DP over all ${ids.length} vertices.`, 1, { root });

    const f0 = new Map<string, number>();
    const f1 = new Map<string, number>();
    const f2 = new Map<string, number>();

    for (const vertex of order) {
        const node = nodeById.get(`node-${vertex}`);
        if (node) {
            node.state = "comparing";
        }
        const kids = children.get(vertex) ?? [];

        let notSelected = 0;
        for (const child of kids) {
            notSelected += Math.max(
                f0.get(child) ?? NEG,
                f1.get(child) ?? NEG,
                f2.get(child) ?? NEG,
            );
        }
        f0.set(vertex, notSelected);
        yield snap(`f0[${vertex}] = ${notSelected}: ${vertex} is left out.`, 2, {
            vertex,
            f0: notSelected,
        });

        let noChild = 0;
        for (const child of kids) {
            noChild += f0.get(child) ?? NEG;
        }
        const selectedAlone = 1 + noChild;
        f1.set(vertex, selectedAlone);
        yield snap(
            `f1[${vertex}] = 1 + ${noChild} = ${selectedAlone}: ${vertex} is selected with no selected child.`,
            3,
            { vertex, f1: selectedAlone },
        );

        let base = 0;
        let best = NEG;
        for (const child of kids) {
            base += f0.get(child) ?? NEG;
            best = Math.max(best, (f1.get(child) ?? NEG) - (f0.get(child) ?? NEG));
        }
        const selectedWithOne = kids.length > 0 ? 1 + base + best : NEG;
        f2.set(vertex, selectedWithOne);
        yield snap(
            kids.length > 0
                ? `f2[${vertex}] = 1 + ${base} + ${best} = ${selectedWithOne}: ${vertex} is selected with one selected child.`
                : `f2[${vertex}] is impossible at a leaf.`,
            4,
            { vertex, f2: selectedWithOne },
        );

        if (node) {
            node.state = "sorted";
        }
    }

    const answer = Math.max(f0.get(root) ?? NEG, f1.get(root) ?? NEG, f2.get(root) ?? NEG);
    yield snap(`The maximum dissociation set has size ${answer}.`, 5, { size: answer });

    const state = new Map<string, number>();
    const bestRoot = Math.max(f0.get(root) ?? NEG, f1.get(root) ?? NEG, f2.get(root) ?? NEG);
    state.set(
        root,
        (f2.get(root) ?? NEG) === bestRoot ? 2 : (f1.get(root) ?? NEG) === bestRoot ? 1 : 0,
    );
    const chosen: string[] = [];
    const queue = [root];
    for (let q = 0; q < queue.length; q += 1) {
        const vertex = queue[q] as string;
        const s = state.get(vertex) ?? 0;
        if (s !== 0) {
            chosen.push(vertex);
        }
        const kids = children.get(vertex) ?? [];
        if (s === 0) {
            for (const child of kids) {
                const values = [f0.get(child) ?? NEG, f1.get(child) ?? NEG, f2.get(child) ?? NEG];
                const top = Math.max(...values);
                state.set(child, values.indexOf(top));
                queue.push(child);
            }
        } else if (s === 1) {
            for (const child of kids) {
                state.set(child, 0);
                queue.push(child);
            }
        } else {
            let pick: string | null = null;
            let best = NEG;
            for (const child of kids) {
                const delta = (f1.get(child) ?? NEG) - (f0.get(child) ?? NEG);
                if (delta > best) {
                    best = delta;
                    pick = child;
                }
            }
            for (const child of kids) {
                state.set(child, child === pick ? 1 : 0);
                queue.push(child);
            }
        }
    }

    for (const node of nodes) {
        node.state = chosen.includes(node.id.replace(/^node-/, "")) ? "path" : "sorted";
    }
    yield snap(`Done: selected ${chosen.length} vertices, ${answer} by the DP.`, 6, {
        size: answer,
        chosen,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Choose vertices so that nobody ends up with two chosen neighbors. At each vertex the DP only needs to know whether it is chosen and how many of its children are chosen, because two chosen children would already exceed the degree budget.",
        invariants: [
            "f0[v] allows any state in the children.",
            "f1[v] selects v and forbids any selected child.",
            "f2[v] selects v together with exactly one selected child, whose own children must be unselected.",
        ],
        correctness:
            "Any dissociation set induces one of the three states at v, and its child intersections respect the transitions: a selected v has at most one selected child, and that child cannot itself have a selected child. Conversely every DP combination yields an induced subgraph of maximum degree one. Induction over the post-order shows the tables are exact, so the root maximum is optimal.",
        complexityRationale:
            "Each vertex scans its children a constant number of times and stores three numbers. The reconstruction also visits each vertex once, so time and space are linear.",
        uses: [
            "Choosing a sparse set of mutually compatible items on a hierarchy",
            "Modeling induced subgraphs of bounded degree",
            "Teaching multi-state tree DP beyond independent sets",
            "Benchmarking exact solvers for dissociation on small instances",
        ],
        references: [
            "Y. Caro and A. Hansberg, New approach to the dissociation number of trees, 2002",
            "M. Yannakakis, Node- and edge-deletion NP-complete problems, 1978",
            "J. A. Bondy and U. S. R. Murty, Graph Theory, 2008",
        ],
        workedExample:
            "On the path A-B-C-D the set {A, B, D} is dissociated: A-B is one edge and D is isolated. Its size is 3, matching ceil(2*4 / 3) = 3.",
    },
    id: "tree-maximum-dissociation-set",
    name: "Tree Maximum Dissociation Set",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and order vertices bottom-up",
        "for v in post-order:",
        "f0[v] <- sum of max(f0[c], f1[c], f2[c])",
        "f1[v] <- 1 + sum of f0[c]",
        "f2[v] <- 1 + best single selected child",
        "answer <- max(f0[root], f1[root], f2[root])",
        "return the maximum dissociation set size",
    ],
};

export default module;
