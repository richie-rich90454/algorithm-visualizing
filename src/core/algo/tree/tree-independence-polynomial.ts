/**
 * tree-independence-polynomial.ts - Independence Polynomial of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The independence polynomial sums x^(size) over all independent vertex sets.
 * On a tree it factors cleanly: if a node is skipped, each child subtree is
 * free to be chosen or not, so multiply the child sums; if the node is taken,
 * no child may be taken, so multiply the child skip-polynomials and shift by
 * one degree for the node itself. Bottom-up multiplication gives the whole
 * polynomial in linear time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2) in the worst case for naive polynomial products
 *   Space: O(V) polynomials stored per node, O(V^2) coefficients in the worst case
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being combined is YELLOW (comparing).
 *   - Its children are ORANGE (visited).
 *   - The final root polynomial is shown with all nodes GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Evaluating at x = 1 counts all independent sets.
 *   - The degree equals the independence number.
 *   - A leaf contributes the factor (1 + x).
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

function multiply(a: number[], b: number[]): number[] {
    const out = new Array<number>(a.length + b.length - 1).fill(0);
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < b.length; j += 1) {
            out[i + j] += a[i] * b[j];
        }
    }
    return out;
}

function add(a: number[], b: number[]): number[] {
    const out = new Array<number>(Math.max(a.length, b.length)).fill(0);
    for (let i = 0; i < out.length; i += 1) {
        out[i] = (a[i] ?? 0) + (b[i] ?? 0);
    }
    return out;
}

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
    const idSet = new Set(ids);
    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    if (ids.length === 0) {
        yield snap("Empty tree - the independence polynomial is 1.", 0, {
            coefficients: "1",
            independentSets: 1,
            maxSetSize: 0,
        });
        return;
    }

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    const roots: string[] = [];
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent && idSet.has(parent)) {
            children.get(parent)?.push(id);
        } else {
            roots.push(id);
        }
    }

    yield snap(`Process the tree bottom-up over ${ids.length} node(s).`, 0, {
        nodes: ids.length,
        roots: roots.length,
    });
    step += 1;

    const post: string[] = [];
    const stack: Array<{ id: string; done: boolean }> = [...roots]
        .reverse()
        .map((id) => ({ id, done: false }));
    const scheduled = new Set<string>(stack.map((entry) => entry.id));
    while (stack.length > 0) {
        const top = stack.pop() as { id: string; done: boolean };
        if (top.done) {
            post.push(top.id);
            continue;
        }
        stack.push({ id: top.id, done: true });
        const kids = children.get(top.id) ?? [];
        for (let i = kids.length - 1; i >= 0; i -= 1) {
            const kid = kids[i] as string;
            if (scheduled.has(kid)) continue;
            scheduled.add(kid);
            stack.push({ id: kid, done: false });
        }
    }

    const take = new Map<string, number[]>();
    const skip = new Map<string, number[]>();

    for (const id of post) {
        for (const node of nodes) node.state = "unvisited";
        const current = byId.get(`node-${id}`);
        if (current) current.state = "comparing";
        for (const child of children.get(id) ?? []) {
            const childNode = byId.get(`node-${child}`);
            if (childNode) childNode.state = "visited";
        }

        yield snap(`Node ${id}: start the skip polynomial at 1.`, 1, { node: id });
        step += 1;

        let skipPoly = [1];
        for (const child of children.get(id) ?? []) {
            const childSum = add(take.get(child) ?? [0], skip.get(child) ?? [1]);
            skipPoly = multiply(skipPoly, childSum);
        }
        skip.set(id, skipPoly);
        yield snap(
            `Node ${id}: skip = product of child (take + skip) = [${skipPoly.join(", ")}].`,
            2,
            {
                node: id,
                skip: skipPoly.join(","),
            },
        );
        step += 1;

        let takePoly = [0, 1];
        for (const child of children.get(id) ?? []) {
            takePoly = multiply(takePoly, skip.get(child) ?? [1]);
        }
        take.set(id, takePoly);
        yield snap(
            `Node ${id}: take = x times product of child skip = [${takePoly.join(", ")}].`,
            3,
            {
                node: id,
                take: takePoly.join(","),
            },
        );
        step += 1;

        const subtree = add(takePoly, skipPoly);
        yield snap(`Node ${id}: subtree polynomial = take + skip = [${subtree.join(", ")}].`, 4, {
            node: id,
            subtree: subtree.join(","),
        });
        step += 1;
    }

    let total = [1];
    for (const root of roots) {
        total = multiply(total, add(take.get(root) ?? [0], skip.get(root) ?? [1]));
    }
    for (const node of nodes) node.state = "sorted";
    yield snap(`Root polynomial: [${total.join(", ")}].`, 5, {
        coefficients: total.join(","),
    });
    step += 1;

    const independentSets = total.reduce((acc, c) => acc + c, 0);
    yield snap(
        `The coefficient of x^k counts independent sets of size k; there are ${independentSets} in total.`,
        6,
        {
            coefficients: total.join(","),
            independentSets,
            maxSetSize: total.length - 1,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Count independent sets by size. For a subtree, either its root is left out, in which case every child subtree is independent on its own, or the root is included, in which case no child can be included. Multiplying and adding these polynomials combines the cases.",
        invariants: [
            "skip[u] counts independent sets of u's subtree that avoid u.",
            "take[u] counts those that contain u.",
            "The subtree polynomial is take[u] + skip[u].",
        ],
        correctness:
            "Every independent set of a subtree either contains the root or not. If it does not, its restriction to each child subtree is independent and arbitrary, which is the product of the child sums. If it does, the children are excluded and each child subtree contributes a set avoiding its root, which is the product of child skips shifted by x for u. The two cases are disjoint and exhaustive, so the recurrence is exact, and multiplying over roots handles a forest.",
        complexityRationale:
            "Each edge triggers a polynomial multiplication whose cost is the product of the two degrees. Summed over the tree this is O(V^2) in the worst case (a path), and the stored polynomials also total O(V^2) coefficients in the worst case.",
        uses: [
            "Counting independent sets and the independence number",
            "Hard-core model partition functions at x = activity",
            "A template for tree DP with generating functions",
        ],
        references: [
            "Gutman and Harary, Generalizations of the Matching Polynomial, 1983",
            "Sokal, Bounds on the Complex Zeros of the Independence Polynomial, 2001",
        ],
        workedExample:
            "A single leaf has skip = 1 and take = x, so its polynomial is 1 + x: the empty set and the singleton. Joining two leaves to a center gives skip = (1+x)^2 and take = x, so the polynomial is x + 1 + 2x + x^2 = 1 + 3x + x^2, matching the three singletons and one pair.",
    },
    id: "tree-independence-polynomial",
    name: "Tree Independence Polynomial",
    category: "tree",
    complexity: { time: "O(V^2)", space: "O(V^2)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and process nodes bottom-up",
        "for a node, let skip be the polynomial when it is not chosen",
        "if it is not chosen, each child may be chosen or not: multiply child sums",
        "let take be x times the product of each child's skip polynomial",
        "the subtree polynomial is take plus skip",
        "at the root, the coefficients count independent sets by size",
        "report the polynomial and the total independent-set count",
    ],
};

export default module;
