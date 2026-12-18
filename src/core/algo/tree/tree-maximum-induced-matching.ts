/**
 * tree-maximum-induced-matching.ts - Maximum induced matching on a tree.
 *
 * An induced matching is a set of edges that are pairwise disjoint and whose
 * endpoints induce no other chosen edge: no edge connects an endpoint of one
 * chosen edge to an endpoint of another. On a tree a three-state postorder DP
 * solves it exactly.
 *
 *   Time:  O(n)
 *   Space: O(n)
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = { parentMap?: Record<string, string | null>; ids?: string[] };
type ChildState = "A" | "B" | "C";

const DEFAULT_PARENTS: Record<string, string | null> = {
    A: null,
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
};

const NEG_INF = Number.NEGATIVE_INFINITY;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawParentMap = task.parentMap ?? DEFAULT_PARENTS;
    const ids = task.ids ?? Object.keys(rawParentMap);
    const known = new Set(ids);
    const parentMap = new Map<string, string | null>();
    for (const id of ids) {
        const parent = rawParentMap[id] ?? null;
        parentMap.set(id, parent !== null && known.has(parent) ? parent : null);
    }

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const [id, parent] of parentMap) {
        if (parent !== null) children.get(parent)?.push(id);
    }

    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string): void => {
        if (seen.has(id)) return;
        seen.add(id);
        for (const child of children.get(id) ?? []) visit(child);
        order.push(id);
    };
    for (const id of ids) visit(id);

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const labels = new Map<string, string>(ids.map((id) => [id, id]));
    const processed = new Set<string>();
    const matched = new Set<string>();

    let step = 0;
    const snapshot = (
        hot: string | null,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => {
                const id = node.id.replace("node-", "");
                const state: EntityState =
                    id === hot ? "comparing" : processed.has(id) ? "sorted" : "unvisited";
                return { ...node, label: labels.get(id) ?? id, state };
            }),
            edges: edges.map((edge) => ({
                ...edge,
                state: matched.has(edge.id) ? ("path" as EntityState) : ("idle" as EntityState),
            })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { vertexCount: ids.length, ...extra },
        };
        step += 1;
        return frame;
    };

    yield snapshot(null, `Maximum induced matching on ${ids.length} vertices.`, 0);

    const a = new Map<string, number>();
    const b = new Map<string, number>();
    const c = new Map<string, number>();
    const bestChild = new Map<string, string>();

    for (const vertex of order) {
        const kids = children.get(vertex) ?? [];
        yield snapshot(vertex, `Process ${vertex} after all of its children.`, 1);

        let aValue = 0;
        for (const child of kids) aValue += b.get(child) ?? 0;
        a.set(vertex, aValue);
        labels.set(vertex, `${vertex} A=${aValue}`);
        yield snapshot(
            vertex,
            `A[${vertex}] = ${aValue}: ${vertex} is matched to its parent, so each child stays unmatched.`,
            2,
            {
                vertex,
                a: aValue,
            },
        );

        let bValue = 0;
        for (const child of kids) bValue += Math.max(b.get(child) ?? 0, c.get(child) ?? NEG_INF);
        b.set(vertex, bValue);
        labels.set(vertex, `${vertex} A=${aValue} B=${bValue}`);
        yield snapshot(
            vertex,
            `B[${vertex}] = ${bValue}: ${vertex} is unmatched, so each child takes its better state.`,
            3,
            {
                vertex,
                b: bValue,
            },
        );

        let cValue = NEG_INF;
        let chosen = "";
        // When v matches child c, every other child must stay unmatched (B):
        // any edge in another child would be adjacent to the chosen edge.
        const baseB = kids.reduce((sum, child) => sum + (b.get(child) ?? 0), 0);
        for (const child of kids) {
            const candidate = 1 + (a.get(child) ?? 0) + (baseB - (b.get(child) ?? 0));
            if (candidate > cValue) {
                cValue = candidate;
                chosen = child;
            }
        }
        c.set(vertex, cValue);
        if (chosen !== "") bestChild.set(vertex, chosen);
        labels.set(
            vertex,
            `${vertex} A=${aValue} B=${bValue} C=${cValue === NEG_INF ? "-inf" : cValue}`,
        );
        yield snapshot(
            vertex,
            `C[${vertex}] = ${cValue === NEG_INF ? "-infinity" : cValue}: match ${vertex} to the best child.`,
            4,
            {
                vertex,
                c: cValue === NEG_INF ? -1 : cValue,
            },
        );

        if (chosen !== "") {
            matched.add(`edge-${vertex}-${chosen}`);
            yield snapshot(
                chosen,
                `Best child of ${vertex} is ${chosen}; the edge ${vertex}-${chosen} joins the matching.`,
                5,
                {
                    vertex,
                    child: chosen,
                },
            );
        }

        processed.add(vertex);
    }

    const root = order[order.length - 1] ?? ids[0] ?? "";
    const answer = root === "" ? 0 : Math.max(b.get(root) ?? 0, c.get(root) ?? NEG_INF);

    matched.clear();
    const chosenState = new Map<string, ChildState>();
    const assign = (vertex: string, state: ChildState): void => {
        if (chosenState.has(vertex)) return;
        chosenState.set(vertex, state);
        const kids = children.get(vertex) ?? [];
        if (state === "A") {
            for (const child of kids) assign(child, "B");
        } else if (state === "B") {
            for (const child of kids) {
                assign(child, (c.get(child) ?? NEG_INF) > (b.get(child) ?? 0) ? "C" : "B");
            }
        } else {
            const best = bestChild.get(vertex);
            for (const child of kids) assign(child, child === best ? "A" : "B");
            if (best !== undefined) matched.add(`edge-${vertex}-${best}`);
        }
    };
    if (root !== "") assign(root, (c.get(root) ?? NEG_INF) > (b.get(root) ?? 0) ? "C" : "B");

    for (const id of ids) processed.add(id);
    yield snapshot(
        null,
        `Done: the maximum induced matching has ${answer} edge${answer === 1 ? "" : "s"}.`,
        6,
        { matching: answer, edges: [...matched] },
    );
}

const module: AlgorithmModule = {
    id: "tree-maximum-induced-matching",
    name: "Tree Maximum Induced Matching",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { parentMap: DEFAULT_PARENTS, ids: ["A", "B", "C", "D", "E", "F", "G"] },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and order every vertex after its children",
        "process vertices in postorder",
        "A[v]: v is matched to its parent, so every child must stay unmatched",
        "B[v]: v is unmatched, so each child picks its better state",
        "C[v]: v is matched to one child, which must be in state A",
        "choose the child that maximizes C[v]",
        "done at the root: answer is max(B[root], C[root])",
    ],
    education: {
        intuition:
            "An induced matching may not put two chosen edges next to each other. Rooting the tree makes that a local rule: a vertex matched upward forces its children to stay completely unmatched, while an unmatched vertex lets each child decide independently.",
        invariants: [
            "A[v], B[v], and C[v] are the best sizes in v's subtree when v is matched to its parent, unmatched, or matched to one child.",
            "A chosen edge never touches another chosen edge, not even through a single intermediate edge.",
            "Every child is assigned exactly one state, so the recurrence covers all valid configurations.",
        ],
        correctness:
            "The three states exhaust the ways a vertex can participate in an induced matching: matched to its parent, matched to a child, or unmatched. Fixing v's state fixes which states its children may take, because any edge incident to a child would be adjacent to v's edge. The recurrence takes the best legal child states, so postorder induction gives the optimum for every subtree and therefore for the root.",
        complexityRationale:
            "Each vertex computes its three values by scanning its children once, and the best child for C[v] is found in the same scan. Every edge is examined a constant number of times, so time is O(n). The three value maps and the children lists use O(n) space.",
        uses: [
            "Selecting widely separated links or sensors in a tree network",
            "Distance-constrained resource placement",
            "Teaching tree DP with a constraint that reaches two edges away",
        ],
        references: [
            "Stockmeyer and Vazirani, NP-completeness of some generalizations of the maximum matching problem, Information Processing Letters, 1982",
            "Golumbic and Lewenstein, New results on induced matchings, Discrete Applied Mathematics, 2000",
        ],
        workedExample:
            "On the path a-b-c-d-e, choosing a-b and d-e is induced because no edge joins their endpoints, for size 2. Adding c-d would touch d-e, so the maximum is 2.",
    },
};

export default module;
