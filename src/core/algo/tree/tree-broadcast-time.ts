/**
 * tree-broadcast-time.ts - Minimum Telephone Broadcast Time on a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In the telephone model one informed vertex places a call to one uninformed
 * neighbor per round, and both endpoints of a call learn the message. Starting
 * with only the root informed, how many rounds does the whole tree need?
 *
 * On a tree the answer has a clean bottom-up recurrence. Let t[v] be the
 * minimum number of rounds to inform the subtree of v once v is informed.
 * A leaf needs nothing, t[v] = 0. An internal vertex can call one child per
 * round, so it should call the child with the largest t first: sorting the
 * child times descending as t1 >= t2 >= ..., the vertex finishes at
 *
 *     t[v] = max over i of (t_i + i),   i = 1, 2, ...
 *
 * The i accounts for the i-th call starting in round i, and the exchange
 * argument shows that calling the slowest subtree first is optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - one post-order pass plus sorting child times
 *   Space: O(n) for the children lists and the t table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being processed is YELLOW (comparing).
 *   - Vertices whose broadcast time is final are GREEN (sorted).
 *   - Untouched vertices stay GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A path of n vertices rooted at one end needs n - 1 rounds.
 *   - A star with L leaves rooted at its center needs L rounds.
 *   - Re-rooting the tree can change the answer, which is why the root is input.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            parentMap?: Record<string, string | null>;
            ids?: string[];
            root?: string;
        } | null) ?? {};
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
    let root = task.root ?? ids[0] ?? "";
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent === null) {
            root = task.root ?? id;
        } else {
            children.get(parent)?.push(id);
        }
    }

    // Post-order: children before parents.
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

    yield snap(`Root the tree at ${root}; each vertex may call one child per round.`, 0, {
        root,
        vertices: ids.length,
    });
    yield snap(`Process vertices bottom-up so every child is finished before its parent.`, 1, {
        root,
    });

    const rounds = new Map<string, number>();
    for (const vertex of order) {
        const node = nodeById.get(`node-${vertex}`);
        if (node) {
            node.state = "comparing";
        }

        const kids = children.get(vertex) ?? [];
        if (kids.length === 0) {
            rounds.set(vertex, 0);
            if (node) {
                node.state = "sorted";
            }
            yield snap(`${vertex} is a leaf: t[${vertex}] = 0.`, 2, { vertex, t: 0 });
            continue;
        }

        const childTimes = kids
            .map((child) => ({ child, time: rounds.get(child) ?? 0 }))
            .sort((a, b) => b.time - a.time || a.child.localeCompare(b.child));

        yield snap(
            `${vertex}: sort children by time descending -> ${childTimes
                .map((entry) => `${entry.child}(${entry.time})`)
                .join(", ")}.`,
            3,
            { vertex, children: childTimes.length },
        );

        let best = 0;
        const terms: string[] = [];
        childTimes.forEach((entry, index) => {
            const finish = entry.time + index + 1;
            terms.push(`${entry.time}+${index + 1}`);
            best = Math.max(best, finish);
        });
        rounds.set(vertex, best);

        if (node) {
            node.state = "sorted";
        }
        yield snap(`t[${vertex}] = max(${terms.join(", ")}) = ${best}.`, 4, { vertex, t: best });
    }

    for (const node of nodes) {
        node.state = "sorted";
    }
    const answer = rounds.get(root) ?? 0;
    yield snap(`Done: broadcasting from ${root} takes ${answer} round(s).`, 5, {
        root,
        rounds: answer,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Once a vertex knows the message it can call only one child per round, so slow subtrees must be started first. Sorting children by their own broadcast time and adding the call's position gives the finish time, and taking the maximum over children gives the vertex's broadcast time.",
        invariants: [
            "t[v] is final for a vertex only after all of its children have final times.",
            "After sorting, the i-th call starts in round i, so the child finishes at t_i + i at the earliest.",
            "The subtree below v can only be informed through v, so the recurrence is exact and not a heuristic.",
        ],
        correctness:
            "The recurrence is optimal by an exchange argument. In any schedule, if a child with a smaller t is called before a child with a larger t, swapping the two calls cannot increase the finish time, because the larger subtree benefits more from the earlier start. Repeated swaps produce the descending order, so the maximum of t_i + i is a lower bound that the descending schedule attains.",
        complexityRationale:
            "Each vertex is processed once in post-order. Sorting the children of v costs O(deg(v) log deg(v)), and the sum of degrees is n - 1, so the total is O(n log n) time. The children lists and the t table hold O(n) entries.",
        uses: [
            "Scheduling a one-to-many notification in a hierarchical network",
            "Modeling rumor spreading when each holder contacts one neighbor per round",
            "Teaching greedy exchange arguments on trees",
            "Bounding the depth of a parallel subroutine call tree",
        ],
        references: [
            "S. M. Hedetniemi, S. T. Hedetniemi, and A. L. Liestman, A survey of gossiping and broadcasting in communication networks, Networks 18 (1988)",
            "A. M. Farley, Broadcast time in communication networks, SIAM Journal on Applied Mathematics 39 (1980)",
            "D. B. West, Introduction to Graph Theory, 2nd ed., Prentice Hall, 2001",
        ],
        workedExample:
            "On the path A-B-C-D rooted at A, D is a leaf with t = 0, C has one child so t = 1, B has t = 2, and A has t = 3: four vertices need three calls. On a star with center A and leaves B, C, D, the center sorts three zeros and computes max(0+1, 0+2, 0+3) = 3.",
    },
    id: "tree-broadcast-time",
    name: "Tree Broadcast Time",
    category: "tree",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
        root: "A",
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and list the children of every vertex",
        "process vertices in post-order, leaves first",
        "a leaf has t[v] <- 0",
        "sort the children of v by t[c] descending",
        "t[v] <- max over i of (t[c_i] + i)",
        "return t[root] as the minimum broadcast time",
    ],
};

export default module;
