/**
 * additive-phylogeny.ts – Additive Phylogeny (tree metric reconstruction)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a distance matrix that obeys the four-point condition, this algorithm
 * rebuilds the unique weighted tree whose leaf-to-leaf path lengths reproduce
 * the matrix. It peels one taxon off at a time: the taxon's "limb length" is
 * the distance from it to the rest of the tree, and after subtracting that
 * limb the remaining distances reveal exactly where on the current tree the
 * taxon attaches.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3)
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The taxon being attached is YELLOW (comparing).
 *   - The attachment point on the existing tree is BLUE (active).
 *   - Finished leaves are GREEN (sorted); internal nodes stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Only additive matrices (satisfying the four-point condition) produce a
 *     tree that matches every entry exactly.
 *   - The reconstructed tree is unique up to suppressing degree-2 vertices.
 *   - Neighbor joining is the heuristic cousin used when the matrix is noisy;
 *     this algorithm is exact when the data really came from a tree.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Attach = { to: string; weight: number };

/**
 * The additive phylogeny generator.
 *
 * @param input `{ matrix, taxa }` where matrix[i][j] is the distance between
 *        taxa i and j.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: number[][]; taxa?: string[] } | null) ?? {};
    const matrix = task.matrix ?? [
        [0, 3, 8, 9],
        [3, 0, 9, 10],
        [8, 9, 0, 9],
        [9, 10, 9, 0],
    ];
    const taxa = task.taxa ?? ["A", "B", "C", "D"];

    const n = Math.min(taxa.length, matrix.length);
    const d: number[][] = matrix.slice(0, n).map((row) => row.slice(0, n));

    // The working tree is undirected; a rooted view is derived per frame so the
    // tree layout engine can place the nodes.
    const adjacency = new Map<string, Attach[]>();
    const label = new Map<string, string>();
    const order: string[] = [];
    const leafOf = new Map<number, string>();
    let internalCounter = 0;

    const addNode = (id: string, text: string): void => {
        if (adjacency.has(id)) return;
        adjacency.set(id, []);
        label.set(id, text);
        order.push(id);
    };
    const addEdge = (a: string, b: string, weight: number): void => {
        adjacency.get(a)?.push({ to: b, weight });
        adjacency.get(b)?.push({ to: a, weight });
    };
    const removeEdge = (a: string, b: string): number => {
        const listA = adjacency.get(a) ?? [];
        const indexA = listA.findIndex((entry) => entry.to === b);
        const weight = indexA >= 0 ? (listA[indexA] as Attach).weight : 0;
        if (indexA >= 0) listA.splice(indexA, 1);
        const listB = adjacency.get(b) ?? [];
        const indexB = listB.findIndex((entry) => entry.to === a);
        if (indexB >= 0) listB.splice(indexB, 1);
        return weight;
    };
    const ensureLeaf = (taxon: number): string => {
        const existing = leafOf.get(taxon);
        if (existing) return existing;
        const id = `L${taxon}`;
        addNode(id, taxa[taxon] ?? String(taxon));
        leafOf.set(taxon, id);
        return id;
    };

    /** Re-root the current tree for the tree layout engine. */
    const parentIds = (): Map<string, string | null> => {
        const parent = new Map<string, string | null>();
        if (order.length === 0) return parent;
        const root = order[0] as string;
        parent.set(root, null);
        const queue: string[] = [root];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const entry of adjacency.get(current) ?? []) {
                if (!parent.has(entry.to)) {
                    parent.set(entry.to, current);
                    queue.push(entry.to);
                }
            }
        }
        return parent;
    };

    let step = 0;
    const snapshot = (
        message: string,
        line: number,
        meta: VisualFrame["meta"],
        highlighted: Set<string> = new Set(),
        active: string | null = null,
    ): VisualFrame => {
        const parent = parentIds();
        const entities: VisualEntity[] = order.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: label.get(id) ?? id,
            value: label.get(id) ?? id,
            state: active === id ? "active" : highlighted.has(id) ? "comparing" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                parentId: parent.get(id) ? `node-${parent.get(id)}` : "root",
            },
        }));
        const edges: VisualEdge[] = [];
        const seen = new Set<string>();
        for (const a of order) {
            for (const entry of adjacency.get(a) ?? []) {
                const key = [a, entry.to].sort().join("|");
                if (seen.has(key)) continue;
                seen.add(key);
                edges.push({
                    id: `edge-${key}`,
                    sourceId: `node-${a}`,
                    targetId: `node-${entry.to}`,
                    label: String(entry.weight),
                    state: active === a || active === entry.to ? "active" : "idle",
                    directed: false,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description: message,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
    };

    const frames: VisualFrame[] = [];

    // Frame 0: the raw distance matrix.
    frames.push(
        snapshot(`Read a ${n} by ${n} distance matrix over [${taxa.slice(0, n).join(", ")}].`, 0, {
            taxa: n,
            edges: 0,
        }),
    );

    if (n === 0) {
        frames.push(
            snapshot("No taxa – the reconstructed tree is empty.", 8, { taxa: 0, edges: 0 }),
        );
        for (const frame of frames) yield frame;
        return;
    }

    /**
     * Rebuild the subtree spanning the taxa in `list` and return a node id
     * inside it.
     */
    const solve = (list: number[]): string => {
        if (list.length === 1) {
            const leaf = ensureLeaf(list[0] as number);
            frames.push(
                snapshot(
                    `A single taxon remains – return leaf ${label.get(leaf)}.`,
                    1,
                    {
                        taxa: list.length,
                        edges: order.length - 1,
                    },
                    new Set([leaf]),
                    leaf,
                ),
            );
            return leaf;
        }
        if (list.length === 2) {
            const a = solve([list[0] as number]);
            const b = solve([list[1] as number]);
            addEdge(a, b, d[list[0] as number]?.[list[1] as number] ?? 0);
            frames.push(
                snapshot(
                    `Two taxa remain – join ${label.get(a)} and ${label.get(b)} with weight ${d[list[0] as number]?.[list[1] as number] ?? 0}.`,
                    2,
                    { taxa: 2, edges: order.length - 1 },
                    new Set([a, b]),
                ),
            );
            return a;
        }

        const j = list[list.length - 1] as number;
        const rest = list.slice(0, -1);
        frames.push(
            snapshot(
                `Peel taxon ${taxa[j]} and keep [${rest.map((t) => taxa[t]).join(", ")}].`,
                3,
                { taxa: list.length, peeled: taxa[j] ?? String(j) },
                new Set([ensureLeaf(j)]),
            ),
        );

        // Limb length: the minimum over pairs of remaining taxa.
        let limb = Number.POSITIVE_INFINITY;
        for (let a = 0; a < rest.length; a += 1) {
            for (let b = a + 1; b < rest.length; b += 1) {
                const i = rest[a] as number;
                const k = rest[b] as number;
                const candidate = (d[i]?.[j] ?? 0) + (d[j]?.[k] ?? 0) - (d[i]?.[k] ?? 0);
                limb = Math.min(limb, candidate / 2);
            }
        }
        if (!Number.isFinite(limb)) limb = 0;
        frames.push(
            snapshot(`Limb length of ${taxa[j]} is ${limb}.`, 4, {
                taxa: list.length,
                limb,
            }),
        );

        for (const x of list) {
            if (d[j]?.[x] !== undefined) d[j][x] = (d[j][x] as number) - limb;
            if (d[x]?.[j] !== undefined) d[x][j] = (d[x][j] as number) - limb;
        }
        frames.push(
            snapshot(`Subtract ${limb} from every distance involving ${taxa[j]}.`, 5, {
                taxa: list.length,
                limb,
            }),
        );

        // Find the pair that lies on the path to j after the subtraction.
        let pairI = rest[0] as number;
        let pairK = rest[1] as number;
        let bestGap = Number.POSITIVE_INFINITY;
        for (let a = 0; a < rest.length; a += 1) {
            for (let b = a + 1; b < rest.length; b += 1) {
                const i = rest[a] as number;
                const k = rest[b] as number;
                const gap = Math.abs((d[i]?.[k] ?? 0) - ((d[i]?.[j] ?? 0) + (d[j]?.[k] ?? 0)));
                if (gap < bestGap) {
                    bestGap = gap;
                    pairI = i;
                    pairK = k;
                }
            }
        }
        const x = d[pairI]?.[j] ?? 0;
        frames.push(
            snapshot(
                `On the path ${taxa[pairI]}-${taxa[pairK]}, ${taxa[j]} attaches at distance ${x} from ${taxa[pairI]}.`,
                6,
                { taxa: list.length, from: taxa[pairI] ?? "", to: taxa[pairK] ?? "", x },
                new Set([ensureLeaf(j)]),
            ),
        );

        // Build the rest first, then graft j onto it.
        solve(rest);
        const leafJ = ensureLeaf(j);
        const start = ensureLeaf(pairI);
        const goal = ensureLeaf(pairK);

        // Recover the start-goal path in the current tree.
        const parent = new Map<string, { prev: string; weight: number }>();
        const seen = new Set<string>([start]);
        const queue: string[] = [start];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            if (current === goal) break;
            for (const entry of adjacency.get(current) ?? []) {
                if (!seen.has(entry.to)) {
                    seen.add(entry.to);
                    parent.set(entry.to, { prev: current, weight: entry.weight });
                    queue.push(entry.to);
                }
            }
        }
        const chain: Array<{ node: string; weight: number }> = [];
        let cursor = goal;
        while (cursor !== start) {
            const entry = parent.get(cursor);
            if (!entry) break;
            chain.push({ node: cursor, weight: entry.weight });
            cursor = entry.prev;
        }
        chain.push({ node: start, weight: 0 });
        chain.reverse();

        const epsilon = 1e-9;
        let remaining = x;
        let attachNode: string | null = null;
        for (let t = 0; t < chain.length; t += 1) {
            const current = chain[t] as { node: string; weight: number };
            if (t === chain.length - 1) {
                attachNode = current.node;
                break;
            }
            const nextWeight = (chain[t + 1] as { node: string; weight: number }).weight;
            if (remaining <= epsilon) {
                attachNode = current.node;
                break;
            }
            if (remaining < nextWeight - epsilon) {
                // Split the edge at the attachment point.
                const next = chain[t + 1] as { node: string; weight: number };
                removeEdge(current.node, next.node);
                const splitId = `I${++internalCounter}`;
                addNode(splitId, splitId);
                addEdge(current.node, splitId, remaining);
                addEdge(splitId, next.node, nextWeight - remaining);
                attachNode = splitId;
                break;
            }
            if (Math.abs(remaining - nextWeight) <= epsilon) {
                attachNode = (chain[t + 1] as { node: string }).node;
                break;
            }
            remaining -= nextWeight;
        }
        if (!attachNode) attachNode = goal;

        addEdge(attachNode, leafJ, limb);
        frames.push(
            snapshot(
                `Graft ${taxa[j]} onto ${label.get(attachNode) ?? attachNode} with limb ${limb}.`,
                7,
                { taxa: list.length, limb, edges: order.length - 1 },
                new Set([leafJ]),
                attachNode,
            ),
        );
        return attachNode;
    };

    solve(Array.from({ length: n }, (_value, index) => index));
    frames.push(
        snapshot("The reconstructed tree reproduces every input distance.", 8, {
            taxa: n,
            edges: order.length - 1,
            nodes: order.length,
        }),
    );

    for (const frame of frames) {
        yield frame;
    }
}

/** The additive phylogeny module, registered with the engine. */
const module: AlgorithmModule = {
    id: "additive-phylogeny",
    name: "Additive Phylogeny",
    category: "tree",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: {
        matrix: [
            [0, 3, 8, 9],
            [3, 0, 9, 10],
            [8, 9, 0, 9],
            [9, 10, 9, 0],
        ],
        taxa: ["A", "B", "C", "D"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the distance matrix for the taxa",
        "if one taxon remains, return it as a leaf",
        "if two remain, join them with their distance",
        "take the last taxon j and put the others in R",
        "limb = min over i,k in R of (d(i,j)+d(j,k)-d(i,k))/2",
        "subtract limb from every distance to j",
        "find i,k in R with d(i,k) = d(i,j) + d(j,k)",
        "recurse on R, then attach j at distance d(i,j) from i toward k",
        "done: return the reconstructed weighted tree",
    ],
    education: {
        intuition:
            "If the distances really come from a tree, each taxon hangs off the rest by a single limb. Subtract that limb and the remaining numbers tell you where the taxon's attachment point sits on the path between two other taxa. Peel one taxon at a time and the tree builds itself.",
        invariants: [
            "Before each recursive call, the matrix restricted to the remaining taxa is still additive.",
            "The limb length is the shortest distance from the peeled taxon to any point of the remaining tree.",
            "After subtracting the limb, the peeled taxon lies exactly on a path between two remaining taxa.",
        ],
        correctness:
            "For an additive matrix there is a unique weighted tree realizing it. The limb length formula is the minimum over pairs of the excess distance, which equals the distance from the taxon to the tree spanning the others. Subtracting it makes the taxon lie on a path, and the pair satisfying d(i,k) = d(i,j) + d(j,k) identifies that path. Grafting at distance d(i,j) from i therefore reproduces all distances, and induction on the number of taxa finishes the argument.",
        complexityRationale:
            "There are n levels of recursion. At each level the limb computation and the pair search scan O(n^2) pairs, and locating the attachment point walks a path of O(n) nodes, so the total is O(n^3). The distance matrix dominates the space at O(n^2).",
        uses: [
            "Reconstructing phylogenetic trees from exact evolutionary distances",
            "Validating that a distance matrix is additive before trusting a tree",
            "Building hierarchical cluster structures from ultrametric-like data",
        ],
        references: [
            "Waterman, M. S., Smith, T. F., Singh, M., and Beyer, W. A. (1977). Additive evolutionary trees. Journal of Theoretical Biology 64, 199-213.",
            "Buneman, P. (1974). A note on the metric properties of trees. Journal of Combinatorial Theory, Series B 17, 48-50.",
            "Felsenstein, J. (2004). Inferring Phylogenies. Sinauer Associates, Chapter 7.",
        ],
        workedExample:
            "For the matrix over A, B, C, D with d(A,B)=3, d(A,C)=8, d(A,D)=9, d(B,C)=9, d(B,D)=10, d(C,D)=9: peeling D gives limb 5. After subtracting 5, D is 4 from A and 4 from C, so D attaches 4 along the A-C path. Recursing on A, B, C and then grafting reproduces all six distances exactly.",
    },
};

export default module;
