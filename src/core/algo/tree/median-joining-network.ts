/**
 * median-joining-network.ts – Median-Joining Network Construction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Median-joining builds a network that connects related sequences through
 * inferred intermediate sequences called median vectors. The median of three
 * sequences takes, at every position, the character shared by a majority; when
 * all three differ it falls back to the third sequence.
 *
 * This teaching version keeps the minimum spanning tree (MST) of the current
 * node set and repeatedly asks whether adding a median shortens it:
 *
 *   1. Build the MST of the input sequences under Hamming distance.
 *   2. For every triple of nodes, compute its median vector.
 *   3. If the median is new and the MST of the augmented set is shorter,
 *      remember the best improvement.
 *   4. Add the best median, rebuild the MST, and repeat.
 *   5. Stop when no median shortens the tree.
 *
 * The final structure is the MST over the original sequences plus every median
 * that paid for itself, which is the Steiner-tree core of median joining.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T · k^2 log k) where T is the number of triples evaluated
 *   Space: O(k^2) for k nodes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The three sequences forming a median are YELLOW (comparing).
 *   - An accepted median vector is PURPLE (pivot).
 *   - Tree edges are BLUE (active) when newly added and GRAY (idle) otherwise.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every accepted median strictly decreases the MST length.
 *   - Original sequences are never removed from the network.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface NetworkNode {
    id: string;
    sequence: string;
}

function hamming(a: string, b: string): number {
    const length = Math.min(a.length, b.length);
    let total = 0;
    for (let i = 0; i < length; i += 1) {
        if (a[i] !== b[i]) {
            total += 1;
        }
    }
    return total;
}

function median3(a: string, b: string, c: string): string {
    const length = Math.min(a.length, b.length, c.length);
    let out = "";
    for (let i = 0; i < length; i += 1) {
        const x = a[i] as string;
        const y = b[i] as string;
        const z = c[i] as string;
        if (x === y || x === z) {
            out += x;
        } else if (y === z) {
            out += y;
        } else {
            out += z;
        }
    }
    return out;
}

function computeMst(sequences: string[]): { edges: Array<[number, number]>; length: number } {
    const n = sequences.length;
    if (n === 0) {
        return { edges: [], length: 0 };
    }
    const inTree = new Array<boolean>(n).fill(false);
    const best = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
    const parent = new Array<number>(n).fill(-1);
    inTree[0] = true;
    best[0] = 0;
    for (let v = 1; v < n; v += 1) {
        best[v] = hamming(sequences[0] as string, sequences[v] as string);
        parent[v] = 0;
    }
    const edges: Array<[number, number]> = [];
    let length = 0;
    for (let count = 1; count < n; count += 1) {
        let chosen = -1;
        for (let v = 0; v < n; v += 1) {
            if (inTree[v]) {
                continue;
            }
            if (
                chosen === -1 ||
                (best[v] as number) < (best[chosen] as number) ||
                ((best[v] as number) === (best[chosen] as number) && v < chosen)
            ) {
                chosen = v;
            }
        }
        if (chosen === -1) {
            break;
        }
        inTree[chosen] = true;
        length += best[chosen] as number;
        edges.push([parent[chosen] as number, chosen]);
        for (let v = 0; v < n; v += 1) {
            if (inTree[v]) {
                continue;
            }
            const d = hamming(sequences[chosen] as string, sequences[v] as string);
            if (
                d < (best[v] as number) ||
                (d === (best[v] as number) && chosen < (parent[v] as number))
            ) {
                best[v] = d;
                parent[v] = chosen;
            }
        }
    }
    edges.sort((left, right) => left[0] - right[0] || left[1] - right[1]);
    return { edges, length };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sequences?: Array<{ id: string; sequence: string }> } | null) ?? {};
    const raw = task.sequences ?? [
        { id: "S1", sequence: "AAAA" },
        { id: "S2", sequence: "AATT" },
        { id: "S3", sequence: "ATAT" },
        { id: "S4", sequence: "TATA" },
        { id: "S5", sequence: "TTAA" },
    ];
    const nodes: NetworkNode[] = raw.map((entry) => ({
        id: entry.id,
        sequence: entry.sequence,
    }));
    const nodeIds = (): string[] => nodes.map((node) => node.id);
    const sequences = (): string[] => nodes.map((node) => node.sequence);
    let currentEdges: Array<[number, number]> = [];
    let mstLength = 0;
    let medianCounter = 0;
    let step = 0;

    const snapshot = (
        description: string,
        line: number,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | string[]> = {},
    ): VisualFrame => {
        const visualEdges: VisualEdge[] = currentEdges.map(([u, v]) => ({
            id: `edge-${nodes[u]?.id}-${nodes[v]?.id}`,
            sourceId: `node-${nodes[u]?.id}`,
            targetId: `node-${nodes[v]?.id}`,
            label: String(hamming(nodes[u]?.sequence ?? "", nodes[v]?.sequence ?? "")),
            state: "idle",
            directed: false,
        }));
        return {
            stepNumber: step,
            entities: makeGraphNodes(nodeIds()).map((node) => ({
                ...node,
                state: states.get(node.label) ?? "unvisited",
            })),
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { nodes: nodes.length, mstLength, ...meta },
        };
    };

    yield snapshot(
        `Read ${nodes.length} sequences of length ${nodes[0]?.sequence.length ?? 0}.`,
        0,
        new Map(nodes.map((node) => [node.id, "visited"])),
    );
    step += 1;

    const distances: string[] = [];
    for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
            distances.push(
                `${nodes[i]?.id}-${nodes[j]?.id}:${hamming(nodes[i]?.sequence ?? "", nodes[j]?.sequence ?? "")}`,
            );
        }
    }
    yield snapshot(`Pairwise Hamming distances: ${distances.join(", ")}.`, 1, new Map());
    step += 1;

    const initial = computeMst(sequences());
    mstLength = initial.length;
    for (let index = 0; index < initial.edges.length; index += 1) {
        currentEdges = initial.edges.slice(0, index + 1);
        const [u, v] = initial.edges[index] as [number, number];
        yield snapshot(
            `Add MST edge ${nodes[u]?.id}-${nodes[v]?.id} of weight ${hamming(nodes[u]?.sequence ?? "", nodes[v]?.sequence ?? "")}; total ${currentEdges.reduce((sum, [a, b]) => sum + hamming(nodes[a]?.sequence ?? "", nodes[b]?.sequence ?? ""), 0)}.`,
            2,
            new Map([
                [nodes[u]?.id ?? "", "active"],
                [nodes[v]?.id ?? "", "active"],
            ]),
        );
        step += 1;
    }

    // Each accepted median lowers the MST length by at least one, but that
    // bound can be huge; cap the node count so the triple search stays finite.
    const MAX_NODES = 24;
    let improved = true;
    while (improved && nodes.length < MAX_NODES) {
        improved = false;
        let bestSaving = 0;
        let bestMedian = "";
        let bestTriple = "";
        for (let i = 0; i < nodes.length; i += 1) {
            for (let j = i + 1; j < nodes.length; j += 1) {
                for (let k = j + 1; k < nodes.length; k += 1) {
                    const a = nodes[i] as NetworkNode;
                    const b = nodes[j] as NetworkNode;
                    const c = nodes[k] as NetworkNode;
                    const median = median3(a.sequence, b.sequence, c.sequence);
                    const triple = `${a.id},${b.id},${c.id}`;
                    if (nodes.some((node) => node.sequence === median)) {
                        continue;
                    }
                    const tentative = computeMst([...sequences(), median]);
                    const saving = mstLength - tentative.length;
                    yield snapshot(
                        `Median of ${triple} is ${median}; the augmented MST has length ${tentative.length} (saving ${saving}).`,
                        3,
                        new Map([
                            [a.id, "comparing"],
                            [b.id, "comparing"],
                            [c.id, "comparing"],
                        ]),
                        { triple, median, tentativeLength: tentative.length, saving },
                    );
                    step += 1;
                    const better =
                        saving > bestSaving ||
                        (saving === bestSaving &&
                            saving > 0 &&
                            (bestTriple === "" || triple < bestTriple));
                    if (better) {
                        bestSaving = saving;
                        bestMedian = median;
                        bestTriple = triple;
                    }
                }
            }
        }

        if (bestSaving <= 0) {
            yield snapshot(
                `No median shortens the tree further; the network is final.`,
                6,
                new Map(nodes.map((node) => [node.id, "visited"])),
            );
            step += 1;
            break;
        }

        medianCounter += 1;
        const medianId = `m${medianCounter}`;
        nodes.push({ id: medianId, sequence: bestMedian });
        yield snapshot(
            `Add median ${medianId} = ${bestMedian} from triple ${bestTriple}; it saves ${bestSaving} distance unit(s).`,
            4,
            new Map([[medianId, "pivot"]]),
            { median: bestMedian, triple: bestTriple, saving: bestSaving },
        );
        step += 1;

        const rebuilt = computeMst(sequences());
        currentEdges = rebuilt.edges;
        mstLength = rebuilt.length;
        yield snapshot(
            `Rebuild the MST with ${medianId}: ${currentEdges
                .map(([u, v]) => `${nodes[u]?.id}-${nodes[v]?.id}`)
                .join(", ")}; total length ${mstLength}.`,
            5,
            new Map([[medianId, "pivot"]]),
            { mstLength },
        );
        step += 1;
        improved = true;
    }

    yield snapshot(
        `Final network: ${nodes.length} nodes and ${currentEdges.length} edges with total length ${mstLength}.`,
        7,
        new Map(nodes.map((node) => [node.id, "sorted"])),
        { medianCount: medianCounter, sequences: nodes.map((node) => node.sequence) },
    );
}

const module: AlgorithmModule = {
    id: "median-joining-network",
    name: "Median-Joining Network",
    category: "tree",
    complexity: { time: "O(T k^2 log k)", space: "O(k^2)" },
    defaultInput: {
        sequences: [
            { id: "S1", sequence: "AAAA" },
            { id: "S2", sequence: "AATT" },
            { id: "S3", sequence: "ATAT" },
            { id: "S4", sequence: "TATA" },
            { id: "S5", sequence: "TTAA" },
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the aligned sequences",
        "compute all pairwise Hamming distances",
        "build the minimum spanning tree of the sequences",
        "for each triple, compute its median vector and the augmented MST length",
        "if a median shortens the MST, add it to the node set",
        "rebuild the MST including the new median",
        "stop when no median shortens the tree",
        "return the final network",
    ],
    education: {
        intuition:
            "Sampled sequences are often connected only through intermediates that were never observed. A median of three sequences is a plausible such intermediate: it agrees with the majority at every site. If inserting that intermediate shortens the tree that connects everything, it is worth keeping. Repeating the test grows a network that explains the data with less total branch length than the raw spanning tree.",
        invariants: [
            "Every median in the network is the coordinate-wise majority of some triple of nodes.",
            "The maintained MST spans every node currently in the network.",
            "Each accepted median strictly decreases the MST length.",
        ],
        correctness:
            "The procedure terminates because the MST length is a nonnegative integer that strictly decreases with every accepted median. Each accepted median is checked by recomputing the MST over the augmented node set, so the improvement reported is exact for that candidate. When a full pass finds no positive saving, no single median can shorten the tree, which is the stopping condition of this greedy median-joining heuristic.",
        complexityRationale:
            "For k nodes a pass evaluates O(k^3) triples. Each evaluation runs Prim's algorithm in O(k^2 log k) with a simple scan, so a pass costs O(k^5 log k) in the worst case. The node and distance tables use O(k^2) space.",
        uses: [
            "Reconstructing intraspecific haplotype networks from mitochondrial data",
            "Visualizing reticulate evolution and homoplasy",
            "Teaching Steiner points in metric spaces",
        ],
        references: [
            "Bandelt, Forster, and Röhl, Median-Joining Networks for Inferring Intraspecific Phylogenies, Molecular Biology and Evolution 16 (1999)",
            "Posada and Crandall, Intraspecific Gene Genealogies: Trees Grafting into Networks, Trends in Ecology and Evolution 16 (2001)",
        ],
        workedExample:
            "Take AAAA, AATT, and ATAT. At positions 1 and 2 the majority is A, at position 3 it is A (first and third agree), and at position 4 it is T. The median AAAT is distance 1 from each of the three, so a star of length 3 replaces the two-edge MST of length 4 and saves one unit.",
    },
};

export default module;
