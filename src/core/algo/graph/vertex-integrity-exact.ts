/**
 * vertex-integrity-exact.ts – Vertex Integrity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The vertex integrity of a graph is the smallest value of |S| + c over every
 * vertex set S, where c is the number of vertices in the largest connected
 * component left after deleting S. It blends two costs: the vertices we pay
 * to remove and the largest fragment we fail to break apart. A single cut
 * vertex in the middle of a structure is often cheaper than deleting a whole
 * component, so the exact answer comes from trying every subset on a small
 * graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V (V + E)) – every subset is scored with one traversal
 *   Space: O(V + E) for the adjacency and the component marks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the current candidate set S are ORANGE (comparing).
 *   - Vertices of the best set found so far are BLUE (path).
 *   - The final frame keeps the minimizing set highlighted.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Input {
    edges?: Array<[string, string]>;
}

const FALLBACK: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "C"],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : FALLBACK;
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string")
            continue;
        const [a, b] = entry;
        if (a === b) continue;
        const key = [a, b].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push([a, b]);
    }
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    if (labels.length === 0) labels.push("A");
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    const simpleAdjacency: Record<string, string[]> = {};
    for (const label of labels) simpleAdjacency[label] = [];
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        adjacency[i]?.push(j);
        adjacency[j]?.push(i);
        simpleAdjacency[a]?.push(b);
        simpleAdjacency[b]?.push(a);
    }
    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(simpleAdjacency);
    for (const edge of edges) edge.directed = false;
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const largestComponent = (removed: number): number => {
        const visited = new Array<boolean>(n).fill(false);
        let largest = 0;
        for (let start = 0; start < n; start += 1) {
            if (visited[start] || (removed & (1 << start)) !== 0) continue;
            let size = 0;
            const stack = [start];
            visited[start] = true;
            while (stack.length > 0) {
                const v = stack.pop() as number;
                size += 1;
                for (const w of adjacency[v] ?? []) {
                    if (!visited[w] && (removed & (1 << w)) === 0) {
                        visited[w] = true;
                        stack.push(w);
                    }
                }
            }
            largest = Math.max(largest, size);
        }
        return largest;
    };

    const members = (mask: number): string[] => labels.filter((_, v) => (mask & (1 << v)) !== 0);

    let step = 0;
    const snap = (
        description: string,
        line: number,
        removed: number,
        bestMask: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        for (const node of nodes) node.state = "unvisited";
        for (let v = 0; v < n; v += 1) {
            const node = nodeById.get(`node-${labels[v]}`);
            if (!node) continue;
            if ((bestMask & (1 << v)) !== 0) node.state = "path";
            if ((removed & (1 << v)) !== 0) node.state = "comparing";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    // shortcut: the subset scan is 2^n, so cap the input and the number of scored sets.
    const MAX_VERTICES = 16;
    const MAX_SUBSETS = 4096;
    let examined = 0;
    let exhausted = false;

    let best = n;
    let bestMask = 0;
    yield snap(
        `Vertex integrity of ${n} vertex(s): try every set S and score |S| plus the largest remaining component.`,
        0,
        0,
        bestMask,
        { best, vertices: n },
    );

    if (n > MAX_VERTICES) {
        yield snap(
            `Too many vertices (${n}) for the exact subset scan; the cap is ${MAX_VERTICES}.`,
            4,
            0,
            bestMask,
            { best, capped: true },
        );
        return;
    }
    for (let mask = 0; mask < 1 << n; mask += 1) {
        if (examined >= MAX_SUBSETS) {
            exhausted = true;
            break;
        }
        examined += 1;
        const size = mask.toString(2).split("1").length - 1;
        yield snap(`Try S = {${members(mask).join(", ")}} with |S| = ${size}.`, 1, mask, bestMask, {
            mask,
            size,
            best,
        });
        const c = largestComponent(mask);
        const score = size + c;
        yield snap(
            `Remove S: largest component c = ${c}, so the score is ${size} + ${c} = ${score}.`,
            2,
            mask,
            bestMask,
            { mask, size, largest: c, score, best },
        );
        if (score < best) {
            best = score;
            bestMask = mask;
            yield snap(
                `New best: ${score} with S = {${members(mask).join(", ")}}.`,
                3,
                mask,
                bestMask,
                { mask, size, largest: c, score, best },
            );
        }
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        exhausted
            ? `Search capped: best vertex integrity found is ${best}, with S = {${members(bestMask).join(", ")}}.`
            : `Done: vertex integrity ${best}, minimized by S = {${members(bestMask).join(", ")}}.`,
        4,
        bestMask,
        bestMask,
        { best, bestMask, bestSet: members(bestMask).join(","), exhausted },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Vertex integrity measures how much of a graph survives the worst deletion. You choose a set S to delete, pay for its size, and then pay again for the largest connected piece that remains. A good set is one that is small yet shatters the graph into tiny fragments.",
        invariants: [
            "Every candidate score is |S| plus the exact size of the largest component of G minus S.",
            "The recorded best is the minimum score over all subsets examined so far.",
            "The empty set always gives the largest component of the original graph, so the best starts at the vertex count.",
        ],
        correctness:
            "The loop visits every subset of vertices exactly once. For each subset it computes the largest remaining component by a complete traversal, so each score is exact. Keeping the minimum over all subsets therefore returns the definition of vertex integrity, and the stored mask witnesses a set that attains it.",
        complexityRationale:
            "There are 2^V subsets. Scoring one subset traverses at most V vertices and E edge endpoints, so the total is O(2^V (V + E)). The adjacency lists, the visited array, and the recursion-free stack use O(V + E) space.",
        uses: [
            "Measuring how hard a network is to disrupt by removing vertices",
            "Comparing robustness of communication or supply graphs",
            "A worked example of subset enumeration over graph parameters",
        ],
        references: [
            "Barefoot, Entringer, and Swart, Integrity of Trees and Powers of Cycles, 1987",
            "Clark, Entringer, and Fellows, Computational Complexity of Integrity, 1987",
        ],
        workedExample:
            "On two triangles sharing the vertex C, deleting S = {C} leaves two separate edges, so the largest component is 2 and the score is 1 + 2 = 3. Deleting nothing scores 5, and deleting any two vertices leaves a component of at least 2, so 3 is optimal.",
    },
    id: "vertex-integrity-exact",
    name: "Vertex Integrity (Exact)",
    category: "graph",
    complexity: { time: "O(2^V (V + E))", space: "O(V + E)" },
    defaultInput: { edges: FALLBACK },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and start the best score at n",
        "enumerate every vertex subset S",
        "remove S; let c be the largest remaining component",
        "if |S| + c beats the best, record S and the new best",
        "done: report the vertex integrity and a minimizing set",
    ],
};

export default module;
