/**
 * long-path-decomposition.ts – Long-Path Decomposition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Long-path decomposition splits a rooted tree into downward paths by always
 * following the child with the greatest height (the deepest subtree). Every
 * node belongs to exactly one path and every path ends at a leaf. Unlike
 * heavy-light decomposition, which chooses by subtree *size*, this chooses by
 * subtree *height*.
 *
 * The heights are computed in one post-order pass; then an unassigned node is
 * taken and the walk continues through the tallest child until a leaf closes
 * the path. The result has one path per leaf and is the basis of the O(n)
 * memory level-ancestor structure and of linear-space tree knapsack DPs that
 * slide a window along each path.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V)
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being measured or walked is YELLOW (comparing).
 *   - The path currently being built is CYAN (path).
 *   - Finished paths are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Paths partition the vertices.
 *   - The number of paths equals the number of leaves.
 *   - Each path is a chain of parent→child edges.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface LongPathTask {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

/**
 * The Long-Path Decomposition generator.
 *
 * @param input `{ parentMap, ids }` – child→parent map plus ordered ids.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LongPathTask | null) ?? {};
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
    breakParentCycles(parentMap);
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

    // Iterative post-order.
    const postorder: string[] = [];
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
        description: "Long-path decomposition – first compute each subtree's height.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { nodes: ids.length },
    };
    step += 1;

    const height = new Map<string, number>();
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

    for (const id of postorder) {
        const kids = children.get(id) ?? [];
        let h = 0;
        for (const kid of kids) {
            h = Math.max(h, (height.get(kid) ?? 0) + 1);
        }
        height.set(id, h);
        const node = nodeById.get(`node-${id}`);
        if (node) {
            node.state = "comparing";
            node.label = `${id} h=${h}`;
        }
        yield buildFrame(`Height of ${id} is ${h}.`, 1, { node: id, height: h });
        if (node) {
            node.state = "visited";
        }
        step += 1;
    }

    // Walk tallest-child chains from every still-unassigned node.
    const pathOf = new Map<string, number>();
    const paths: string[][] = [];
    for (const node of nodes) {
        node.state = "unvisited";
        node.label = node.label.split(" ")[0] ?? node.label;
    }

    for (const seed of ids) {
        if (pathOf.has(seed)) {
            continue;
        }
        const path: string[] = [];
        let cursor: string | undefined = seed;
        while (cursor !== undefined) {
            pathOf.set(cursor, paths.length);
            path.push(cursor);
            const node = nodeById.get(`node-${cursor}`);
            if (node) {
                node.state = "path";
                node.label = `${cursor} p${paths.length}`;
            }
            yield buildFrame(`Path ${paths.length}: appended ${cursor}.`, cursor === seed ? 2 : 3, {
                path: paths.length,
                node: cursor,
            });
            step += 1;
            const kids = children.get(cursor) ?? [];
            let next: string | undefined;
            let best = -1;
            for (const kid of kids) {
                const h = height.get(kid) ?? 0;
                if (h > best) {
                    best = h;
                    next = kid;
                }
            }
            cursor = next;
        }
        paths.push(path);
        for (const id of path) {
            const node = nodeById.get(`node-${id}`);
            if (node) {
                node.state = "visited";
            }
        }
    }

    const pathOfRecord: Record<string, number> = {};
    for (const [id, index] of pathOf) {
        pathOfRecord[id] = index;
    }
    const heightRecord: Record<string, number> = {};
    for (const [id, h] of height) {
        heightRecord[id] = h;
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done – ${paths.length} paths cover all ${ids.length} nodes.`,
        codeLineNumber: 4,
        layout: "tree",
        meta: {
            root,
            paths,
            pathOf: pathOfRecord,
            height: heightRecord,
        },
    };
}

/** The Long-Path Decomposition module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Follow the deepest subtree from each node. The chains you get by always taking the tallest child partition the tree into paths, one per leaf, and each path is a straight downward run that can be processed with a single sliding window.",
        invariants: [
            "Every node belongs to exactly one path.",
            "The first node of a path is either the root or a child that was not the tallest child of its parent.",
            "Each path is a chain where every next node is a child of the previous one.",
            "A path ends at a leaf.",
        ],
        correctness:
            "Heights are well defined by the post-order recurrence h(v) = 1 + max h(child), with leaves at 0. Seeding paths at unassigned nodes in a fixed order and then walking the maximum-height child assigns each node once: a node is either a seed or reached from its parent, and once assigned it is skipped as a seed. The walk cannot stop before a leaf because a non-leaf always has a child, and it cannot revisit a node because the tree is acyclic and the walk only descends. Hence the paths partition the vertices and each is a downward chain.",
        complexityRationale:
            "The height pass touches every node and edge once. The path walk also visits every node exactly once, since assigned nodes are never walked again. The maps and the explicit stack hold O(V) entries, so both time and space are linear.",
        uses: [
            "O(n) space level-ancestor and LCA structures",
            "Tree knapsack and sliding-window DPs along paths",
            "Memory-efficient tree dynamic programming",
            "Longest-path based tree layout heuristics",
        ],
        references: [
            'M. Bender and M. Farach-Colton, "The Level Ancestor Problem Simplified", Theoretical Computer Science, 2004',
            'P. F. Dietz, "Finding Level-Ancestors in Trees", Journal of Computer and System Sciences, 1994',
            'H. Kaplan and R. Tarjan, "Thin heaps, thick heaps", ACM Transactions on Algorithms, 2008',
        ],
        workedExample:
            "For A with children B and C, B with children D and E, E with child G: heights are G=0, E=1, D=0, B=2, C=0, A=3. Seeding at A follows B then E then G, giving path 0 = [A, B, E, G]. Node C is unassigned and starts path 1 = [C]. Node D starts path 2 = [D]. Three paths, three leaves.",
    },
    id: "long-path-decomposition",
    name: "Long-Path Decomposition",
    category: "tree",
    complexity: { time: "O(V)", space: "O(V)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and list vertices in post-order",
        "height(v) = 0 for a leaf, else 1 + max height(child)",
        "for each vertex still unassigned, start a new path at v",
        "while v is not a leaf, move to the maximum-height child and append it",
        "return the list of paths covering the tree",
    ],
};

export default module;
