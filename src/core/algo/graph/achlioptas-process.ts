/**
 * achlioptas-process.ts – The Achlioptas Process (Explosive Percolation)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Classic random graph growth adds edges one at a time, and the largest
 * component grows smoothly. The Achlioptas process adds a competitive step:
 * draw two random candidate edges and keep only the one that merges the
 * smaller pair of components, measured by the product of their sizes. This
 * "power of two choices" delays the formation of a giant component and then
 * makes it appear abruptly, a phenomenon called explosive percolation.
 *
 * The process starts with n isolated vertices and an empty edge set. In every
 * round two unused edges of the complete graph are drawn, their endpoint
 * component sizes are multiplied, and the edge with the smaller product is
 * inserted. Inserted edges are kept even when they close a cycle. The run ends
 * when the graph becomes connected.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R α(V)) for R rounds with union-find
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two candidate edges are YELLOW (comparing).
 *   - The chosen edge is BLUE (active) and older edges are GRAY (idle).
 *   - The largest component's vertices are ORANGE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The product rule suppresses mergers of two large components.
 *   - The transition from many small components to one giant one is sharp.
 */

import type { AlgorithmModule, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

/** Small deterministic PRNG so every frame sequence is reproducible. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { n?: number; seed?: number } | null) ?? {};
    const n = Math.max(2, Math.min(9, Math.floor(task.n ?? 6)));
    const seed = Math.floor(task.seed ?? 20240517);
    const random = mulberry32(seed);

    const vertices = Array.from({ length: n }, (_, index) => String(index));
    const nodes = makeGraphNodes(vertices);
    const parent = Array.from({ length: n }, (_, index) => index);
    const size = new Array<number>(n).fill(1);

    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) {
            root = parent[root] as number;
        }
        while (parent[x] !== root) {
            const next = parent[x] as number;
            parent[x] = root;
            x = next;
        }
        return root;
    };
    const union = (a: number, b: number): boolean => {
        let ra = find(a);
        let rb = find(b);
        if (ra === rb) {
            return false;
        }
        if (size[ra] < size[rb]) {
            [ra, rb] = [rb, ra];
        }
        parent[rb] = ra;
        size[ra] += size[rb];
        return true;
    };

    const remaining: Array<[number, number]> = [];
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            remaining.push([u, v]);
        }
    }

    const edges: VisualEdge[] = [];
    let components = n;
    let largest = 1;
    let round = 0;
    let step = 0;

    const componentCount = (): number => {
        const roots = new Set<number>();
        for (let v = 0; v < n; v += 1) {
            roots.add(find(v));
        }
        return roots.size;
    };
    const largestSize = (): number => {
        let best = 0;
        const sizes = new Map<number, number>();
        for (let v = 0; v < n; v += 1) {
            const root = find(v);
            sizes.set(root, (sizes.get(root) ?? 0) + 1);
        }
        for (const value of sizes.values()) {
            best = Math.max(best, value);
        }
        return best;
    };

    const snapshot = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const largestRoots = new Set<number>();
        for (let v = 0; v < n; v += 1) {
            if ((size[find(v)] ?? 0) === largest) {
                largestRoots.add(find(v));
            }
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({
                ...node,
                state: largestRoots.has(Number(node.label)) ? "visited" : "unvisited",
            })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { round, components, largest, ...meta },
        };
    };

    yield snapshot(
        `Start with ${n} isolated vertices and no edges; every merge is still possible.`,
        0,
    );
    step += 1;

    while (components > 1 && remaining.length > 0) {
        round += 1;

        const firstIndex = Math.floor(random() * remaining.length);
        const first = remaining.splice(firstIndex, 1)[0] as [number, number];
        let second: [number, number] | null = null;
        if (remaining.length > 0) {
            const secondIndex = Math.floor(random() * remaining.length);
            second = remaining.splice(secondIndex, 1)[0] as [number, number];
        }

        for (const edge of edges) {
            edge.state = "idle";
        }
        yield snapshot(
            second
                ? `Round ${round}: drew candidate edges ${first[0]}-${first[1]} and ${second[0]}-${second[1]}.`
                : `Round ${round}: only candidate edge ${first[0]}-${first[1]} remains.`,
            1,
        );
        step += 1;

        const productOf = (edge: [number, number]): number =>
            (size[find(edge[0])] as number) * (size[find(edge[1])] as number);
        const firstProduct = productOf(first);
        const secondProduct = second ? productOf(second) : Number.POSITIVE_INFINITY;
        yield snapshot(
            `Component-size products: ${first[0]}-${first[1]} → ${firstProduct}` +
                (second ? `, ${second[0]}-${second[1]} → ${secondProduct}.` : "."),
            2,
            { firstProduct, secondProduct },
        );
        step += 1;

        const chosen = firstProduct <= secondProduct ? first : (second as [number, number]);
        const other = chosen === first ? second : first;
        const chosenProduct = Math.min(firstProduct, secondProduct);
        const otherProduct = Math.max(firstProduct, secondProduct);

        edges.push({
            id: `edge-${chosen[0]}-${chosen[1]}`,
            sourceId: `node-${chosen[0]}`,
            targetId: `node-${chosen[1]}`,
            label: "",
            state: "active",
            directed: false,
        });
        yield snapshot(
            `Keep ${chosen[0]}-${chosen[1]} because its product ${chosenProduct} is the smaller of the two.`,
            3,
            {
                chosen: `${chosen[0]}-${chosen[1]}`,
                other: other ? `${other[0]}-${other[1]}` : "",
                chosenProduct,
                otherProduct,
            },
        );
        step += 1;

        const merged = union(chosen[0], chosen[1]);
        if (merged) {
            components -= 1;
        }
        largest = largestSize();
        if (merged) {
            yield snapshot(
                `The chosen edge joined two components, so the component count drops to ${components}.`,
                4,
                { merged: true },
            );
            step += 1;
        }

        yield snapshot(
            components > 1
                ? `${components} components remain; the largest has ${largest} vertices.`
                : `Every vertex now lies in one component after ${round} rounds.`,
            5,
            { merged, edgesAdded: edges.length },
        );
        step += 1;
    }

    if (components > 1) {
        yield snapshot(
            `No candidate edges remain, so the process stops with ${components} components.`,
            5,
            { connected: false, edgesAdded: edges.length },
        );
    } else {
        yield snapshot(
            `Process complete: ${edges.length} edges produced one connected component.`,
            5,
            { connected: true, edgesAdded: edges.length },
        );
    }
}

const module: AlgorithmModule = {
    id: "achlioptas-process",
    name: "Achlioptas Process (Explosive Percolation)",
    category: "graph",
    complexity: { time: "O(R α(V))", space: "O(V + E)" },
    defaultInput: { n: 6, seed: 20240517 },
    visualType: "graph",
    run,
    pseudocode: [
        "start with n isolated vertices and an empty edge set",
        "draw two random edges that have not been considered",
        "compute the product of endpoint component sizes for each",
        "insert the edge with the smaller product (power of two choices)",
        "merge the two components when the inserted edge joined different ones",
        "stop when every vertex lies in a single component",
    ],
    education: {
        intuition:
            "A normal random graph accepts every edge, so the largest component grows gradually. The Achlioptas process makes each insertion compete with another: the winner is the edge whose endpoints live in smaller components. That rule starves mergers between two already-large components, holding the giant component back until it suddenly swallows the remainder.",
        invariants: [
            "The maintained union-find structure always reflects exactly the edges inserted so far.",
            "Every inserted edge was chosen from two uniformly drawn unused edges by the product rule.",
            "The largest component size is nondecreasing from round to round.",
        ],
        correctness:
            "Each round draws two distinct unused edges, evaluates the product of their endpoint component sizes, and inserts the smaller one, so the process follows the product rule exactly. Union-find merges the endpoints when they differ and reports no change when they already coincide, which keeps the component count correct. The loop condition stops precisely when the graph is connected or no edges remain.",
        complexityRationale:
            "Each round performs a constant number of finds and at most one union, costing O(α(V)) with path compression and union by size. Over R rounds the total is O(R α(V)). The DSU arrays, the remaining edge list, and the visual edge list occupy O(V + E) space.",
        uses: [
            "Studying the nature of the percolation transition in random networks",
            "Modeling network formation where links compete for limited resources",
            "Teaching how local selection rules change global phase transitions",
        ],
        references: [
            "Achlioptas, D'Souza, and Spencer, Explosive Percolation in Random Networks, Science 323 (2009)",
            "Janson, Łuczak, and Ruciński, Random Graphs (2000)",
        ],
        workedExample:
            "With four vertices, suppose the two candidates are 0-1 and 2-3. All components are singletons, so both products equal 1; the first candidate is kept and {0,1} becomes a component of size 2. In the next round a candidate 0-2 has product 2·1 = 2 while 2-3 has product 1·1 = 1, so 2-3 is inserted first and two size-2 components have to wait before they can merge.",
    },
};

export default module;
