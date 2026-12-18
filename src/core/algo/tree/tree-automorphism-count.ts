/**
 * tree-automorphism-count.ts – Counting the Automorphisms of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An automorphism of a tree is a permutation of its vertices that preserves
 * adjacency – a symmetry. Trees have no cycles, so every symmetry is generated
 * locally: two child subtrees can be swapped exactly when they look identical,
 * and a vertex with k identical child subtrees contributes a factor k!.
 *
 * The count is computed bottom-up with canonical subtree forms:
 *
 *   form(v) = "(" + sorted forms of children + ")"
 *   aut(v)  = ∏ over identical groups of  size! · aut(child)^size
 *
 * For an unrooted tree, root it at a center. If there are two centers, also
 * count the symmetries that swap the two halves, which exist exactly when the
 * two rooted halves are isomorphic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · h) for h the height, O(n^2) with string forms in the worst case
 *   Space: O(n · h) for the canonical forms
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being processed is YELLOW (comparing).
 *   - Finished subtrees are GREEN (sorted).
 *   - The center(s) are PURPLE (pivot) until processed.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Identical child forms mean the subtrees are interchangeable.
 *   - A path has exactly two automorphisms; a star with k leaves has k!.
 *   - With two centers the count is a·b, doubled to 2·a·b when the two halves
 *     are isomorphic.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

const factorial = (k: number): number => {
    let result = 1;
    for (let i = 2; i <= k; i += 1) {
        result *= i;
    }
    return result;
};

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

    const adj = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const p = parentMap.get(id) ?? null;
        if (p !== null && adj.has(p)) {
            adj.get(p)?.push(id);
            adj.get(id)?.push(p);
        }
    }

    // Leaf peeling finds the one or two centers of the tree.
    const degree = new Map<string, number>(ids.map((id) => [id, adj.get(id)?.length ?? 0]));
    let leaves = ids.filter((id) => (degree.get(id) ?? 0) <= 1);
    let remaining = ids.length;
    while (remaining > 2 && leaves.length > 0) {
        remaining -= leaves.length;
        const next: string[] = [];
        for (const leaf of leaves) {
            for (const neighbor of adj.get(leaf) ?? []) {
                degree.set(neighbor, (degree.get(neighbor) ?? 0) - 1);
                if ((degree.get(neighbor) ?? 0) === 1) {
                    next.push(neighbor);
                }
            }
        }
        leaves = next;
    }
    const centers = leaves.length > 0 ? leaves : ids.slice(0, 1);

    const form = new Map<string, string>();
    const aut = new Map<string, number>();
    let current = "";
    let finished = false;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => {
            let state: VisualEntity["state"] = "unvisited";
            if (finished) {
                state = "sorted";
            } else if (node.label === current) {
                state = "comparing";
            } else if (aut.has(node.label)) {
                state = "sorted";
            } else if (centers.includes(node.label)) {
                state = "pivot";
            }
            return {
                ...node,
                label: aut.has(node.label) ? `${node.label} (${aut.get(node.label)})` : node.label,
                state,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { step, ...extra },
        };
    };

    yield snap("Read the tree and treat it as unrooted.", 0);

    yield snap(
        `Find the center${centers.length > 1 ? "s" : ""} by peeling leaves: ${centers.join(", ")}.`,
        1,
        { centers: centers.join(",") },
    );

    function* processSide(start: string, blocked: string): Generator<VisualFrame, void, unknown> {
        const par = new Map<string, string>([[start, blocked]]);
        const visited = new Set<string>([start]);
        const kids = new Map<string, string[]>();
        const queue: string[] = [start];
        for (let i = 0; i < queue.length; i += 1) {
            const u = queue[i] as string;
            kids.set(u, []);
            for (const w of adj.get(u) ?? []) {
                if (w === par.get(u) || visited.has(w)) {
                    continue;
                }
                visited.add(w);
                par.set(w, u);
                kids.get(u)?.push(w);
                queue.push(w);
            }
        }
        const postorder = [...queue].reverse();
        for (const id of postorder) {
            current = id;
            yield snap(`Post-order vertex ${id}.`, 2, { vertex: id });
            const childForms = (kids.get(id) ?? []).map((k) => form.get(k) ?? "");
            yield snap(`Child forms of ${id}: ${childForms.join(" ") || "none"}.`, 3, {
                vertex: id,
            });
            const groups = new Map<string, string[]>();
            for (const child of kids.get(id) ?? []) {
                const f = form.get(child) ?? "";
                const members = groups.get(f) ?? [];
                members.push(child);
                groups.set(f, members);
            }
            yield snap(`Group the children of ${id} into ${groups.size} class(es).`, 4, {
                vertex: id,
                groups: groups.size,
            });
            let value = 1;
            for (const members of groups.values()) {
                value *=
                    factorial(members.length) *
                    Math.pow(aut.get(members[0] as string) ?? 1, members.length);
            }
            aut.set(id, value);
            form.set(id, `(${childForms.slice().sort().join("")})`);
            yield snap(`${id} has ${value} automorphism(s) of its rooted subtree.`, 5, {
                vertex: id,
                aut: value,
            });
        }
    }

    if (centers.length <= 1) {
        const center = centers[0] as string;
        yield* processSide(center, "");
        const total = aut.get(center) ?? 1;
        yield snap(`One center – the rooted count ${total} is the answer.`, 6, { total });
        finished = true;
        yield snap(`Done – the tree has ${total} automorphism(s).`, 7, { automorphisms: total });
        return;
    }

    const [c1, c2] = centers as [string, string];
    yield* processSide(c1, c2);
    yield* processSide(c2, c1);
    const a = aut.get(c1) ?? 1;
    const b = aut.get(c2) ?? 1;
    const isomorphic = form.get(c1) === form.get(c2);
    const total = isomorphic ? 2 * a * b : a * b;
    yield snap(
        `Two centers: ${a} × ${b} symmetries fixing both${
            isomorphic
                ? `, doubled by swapping the halves`
                : ", with no swap because the halves differ"
        }.`,
        6,
        { total },
    );
    finished = true;
    yield snap(`Done – the tree has ${total} automorphism(s).`, 7, { automorphisms: total });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A symmetry of a tree can only permute identical-looking branches. Give every subtree a canonical fingerprint; children with the same fingerprint form a group that can be permuted freely, and each group of size k contributes k! times the internal symmetries of its members, raised to the k-th power. Rooting at a center makes every symmetry visible, with one extra swap term when two centers exist.",
        invariants: [
            "Two rooted subtrees have the same canonical form exactly when they are isomorphic.",
            "The automorphism count of a vertex is the product over groups of size! · childAut^size.",
            "A tree has one center or two adjacent centers.",
        ],
        correctness:
            "Induct on the height. For a leaf the count is 1. For an internal vertex, an automorphism permutes children only among isomorphic subtrees: within a group of k identical children it can choose any permutation (k!) and independently use any automorphism of each child (childAut^k), and different groups are independent, giving the product formula. The canonical form is a complete isomorphism invariant by the same induction. For two centers, every unrooted symmetry either fixes both centers (a·b choices) or swaps them. A swap is a pair of isomorphisms, one in each direction, so it exists exactly when the halves are isomorphic and then also has a·b choices; the total doubles to 2ab.",
        complexityRationale:
            "Each vertex is processed once and its children are sorted; with short forms this is O(n log n) comparisons of strings whose length is proportional to subtree size, so O(n · h) typical and O(n^2) worst case. The form and value tables hold one entry per vertex.",
        uses: [
            "Canonical labeling of trees in cheminformatics",
            "Symmetry detection in parse and expression trees",
            "Counting distinct embeddings of phylogenetic trees",
            "Burnside-style enumeration where the group order is needed",
        ],
        references: [
            "A. V. Aho, J. E. Hopcroft and J. D. Ullman, The Design and Analysis of Computer Algorithms, 1974 (tree isomorphism)",
            "M. C. Golumbic, Algorithmic Graph Theory and Perfect Graphs, 1980",
            "G. Sabidussi, Graph derivatives, 1961 (tree automorphism groups)",
        ],
        workedExample:
            "A path on five vertices has center m with two identical branches of two vertices each. Each branch has automorphism count 1, the group has size 2, so aut(m) = 2! = 2, matching the reflection symmetry. A star with three leaves has one center and a single group of size 3, giving 3! = 6.",
    },
    id: "tree-automorphism-count",
    name: "Tree Automorphism Counting",
    category: "tree",
    complexity: { time: "O(n · h)", space: "O(n · h)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree and treat it as unrooted",
        "find the one or two centers and root there",
        "for each vertex in post-order",
        "  compute the canonical form of each child subtree",
        "  group children with identical forms",
        "  aut(v) ← product over groups of size! · aut(child)^size",
        "if there are two centers, add the swap term when both halves match",
        "done: report the total automorphism count",
    ],
};

export default module;
