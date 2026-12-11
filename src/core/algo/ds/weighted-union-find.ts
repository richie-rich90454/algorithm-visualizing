/**
 * weighted-union-find.ts - Union-Find with Potentials
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An ordinary union-find tracks which elements are connected. A weighted (or
 * potential) union-find also stores a numeric offset from every element to its
 * parent, so it can answer difference constraints of the form
 * x[b] - x[a] = w. Path compression must then rewrite the offsets, not just
 * the parent pointers, and two elements already in one component can disagree
 * about their offset, which reports an inconsistent system.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((n + m) α(n)) for m constraints, α the inverse Ackermann function
 *   Space: O(n) for parents, sizes, and potentials
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Elements are nodes labeled with their parent and potential.
 *   - The two endpoints under consideration are YELLOW (active).
 *   - Elements on a compressed path are ORANGE (comparing).
 *   - Merged roots turn GREEN (sorted); a violated constraint turns RED.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    n?: number;
    constraints?: Array<[number, number, number]>;
}

const DEFAULT_CONSTRAINTS: Array<[number, number, number]> = [
    [0, 1, 1],
    [1, 2, 1],
    [2, 3, 1],
    [0, 4, 5],
    [3, 0, 2],
];
const MAX_ELEMENTS = 8;

interface Walk {
    root: number;
    value: number;
    path: number[];
}

/**
 * Walk to the root, accumulating x[start] - x[root] without changing anything.
 */
function walk(parent: number[], potential: number[], start: number): Walk {
    const path: number[] = [];
    let current = start;
    let value = 0;
    while ((parent[current] as number) !== current) {
        path.push(current);
        value += potential[current] ?? 0;
        current = parent[current] as number;
    }
    return { root: current, value, path };
}

/**
 * Point every node on the path directly at the root and rewrite its potential.
 */
function compress(parent: number[], potential: number[], info: Walk): void {
    let prefix = info.value;
    for (const node of info.path) {
        const old = potential[node] ?? 0;
        parent[node] = info.root;
        potential[node] = prefix;
        prefix -= old;
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.constraints) ? task.constraints : DEFAULT_CONSTRAINTS;
    const valid = raw.filter(
        (triple) =>
            Array.isArray(triple) &&
            Number.isFinite(triple[0]) &&
            Number.isFinite(triple[1]) &&
            Number.isFinite(triple[2]),
    );
    const maxIndex = valid.reduce(
        (m, triple) => Math.max(m, Math.floor(triple[0] as number), Math.floor(triple[1] as number)),
        -1,
    );
    const requested = Math.floor(Number(task.n ?? maxIndex + 1));
    const n = Math.max(1, Math.min(MAX_ELEMENTS, Number.isFinite(requested) ? requested : 1));
    const constraints = valid
        .map((triple) => [
            Math.floor(triple[0] as number),
            Math.floor(triple[1] as number),
            triple[2] as number,
        ] as [number, number, number])
        .filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n);

    const parent = Array.from({ length: n }, (_, i) => i);
    const size = new Array<number>(n).fill(1);
    const potential = new Array<number>(n).fill(0);

    const nodeState = new Map<number, EntityState>();
    const edgeState = new Map<number, EntityState>();
    let step = 0;
    let conflict = -1;

    const frame = (description: string, codeLineNumber: number): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: n }, (_, i) => ({
            id: `node-${i}`,
            type: "node" as const,
            label: `${i}→${parent[i]} (p=${potential[i]})`,
            value: i,
            state: nodeState.get(i) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: String(i), parent: parent[i] as number, potential: potential[i] as number },
        }));
        const edges: VisualEdge[] = constraints.map(([a, b, w], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: String(w),
            state: edgeState.get(index) ?? "idle",
            directed: true,
        }));
        const values = Array.from({ length: n }, (_, i) => walk(parent, potential, i).value);
        const stepNumber = step;
        step += 1;
        return {
            stepNumber,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                constraints: constraints.length,
                merged: parent.filter((p, i) => p !== i).length,
                conflict,
                values,
            },
        };
    };

    yield frame(
        `Start with ${n} elements, each its own root with potential 0, and ${constraints.length} difference constraint(s).`,
        0,
    );

    for (let index = 0; index < constraints.length; index += 1) {
        const [a, b, w] = constraints[index] as [number, number, number];
        nodeState.clear();
        for (let i = 0; i < n; i += 1) nodeState.set(i, "unvisited");
        edgeState.set(index, "comparing");
        nodeState.set(a, "active");
        nodeState.set(b, "active");

        const wa = walk(parent, potential, a);
        const wb = walk(parent, potential, b);
        for (const node of wa.path) nodeState.set(node, "comparing");
        for (const node of wb.path) nodeState.set(node, "comparing");
        yield frame(
            `find(${a}) climbs [${wa.path.join(" → ") || a}] to root ${wa.root}; find(${b}) climbs [${wb.path.join(" → ") || b}] to root ${wb.root}.`,
            1,
        );

        compress(parent, potential, wa);
        compress(parent, potential, wb);
        yield frame(
            `Compress both paths: ${a} now points at ${wa.root} with potential ${potential[a]}, ${b} at ${wb.root} with potential ${potential[b]}.`,
            2,
        );

        const difference = wb.value - wa.value;
        yield frame(
            `Roots ${wa.root} and ${wb.root}: current x[${b}] - x[${a}] = ${difference}, required ${w}.`,
            3,
        );

        if (wa.root !== wb.root) {
            let root: number;
            let child: number;
            let offset: number;
            if ((size[wa.root] as number) >= (size[wb.root] as number)) {
                root = wa.root;
                child = wb.root;
                offset = w + wa.value - wb.value;
            } else {
                root = wb.root;
                child = wa.root;
                offset = wb.value - wa.value - w;
            }
            parent[child] = root;
            potential[child] = offset;
            size[root] = (size[root] as number) + (size[child] as number);
            edgeState.set(index, "sorted");
            nodeState.set(root, "sorted");
            nodeState.set(child, "visited");
            yield frame(
                `Link root ${child} under root ${root} with potential ${offset}, which satisfies x[${b}] - x[${a}] = ${w}.`,
                4,
            );
        } else if (difference !== w) {
            conflict = index;
            edgeState.set(index, "error");
            nodeState.set(a, "error");
            nodeState.set(b, "error");
            yield frame(
                `Constraint ${index} is violated: x[${b}] - x[${a}] is ${difference}, not ${w}.`,
                5,
            );
            yield frame(`Done: the constraints are inconsistent at constraint ${index}.`, 6);
            return;
        } else {
            edgeState.set(index, "sorted");
        }
    }

    yield frame(`Done: all ${constraints.length} difference constraints are consistent.`, 6);
}

const module: AlgorithmModule = {
    id: "weighted-union-find",
    name: "Weighted Union-Find",
    category: "data-structures",
    complexity: { time: "O((n + m) α(n))", space: "O(n)" },
    defaultInput: { n: 5, constraints: DEFAULT_CONSTRAINTS },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize parent[i] ← i and potential[i] ← 0",
        "find(x): walk parent pointers accumulating potentials",
        "compress the path and rewrite each potential to the root",
        "union(a, b, delta): compare roots and accumulated potentials",
        "if roots differ: link them with potential delta + pot(a) − pot(b)",
        "if roots match and potentials disagree: report inconsistency",
        "done: every constraint is satisfied or the first conflict is reported",
    ],
    education: {
        intuition:
            "A union-find answers whether two items are connected, but a weighted union-find also answers how far apart they are. Each item stores its offset to its parent, so walking to the root accumulates the offset to the component representative. Merging two components fixes the offset between their roots, and path compression keeps the walks short by pointing nodes directly at the root with corrected offsets.",
        invariants: [
            "potential[x] always equals x[x] - x[parent[x]] for the abstract values x.",
            "Every node on a compressed path points at the root with an exact offset.",
            "Two elements in the same component have a well-defined offset difference.",
        ],
        correctness:
            "The potential is exact for each parent link, so summing along a root path gives the true difference between an element and its representative. Compression preserves those differences by rewriting each potential as the remaining sum to the root. When two roots are joined, the chosen offset makes the new constraint exact; when the roots already agree, the constraint holds exactly when the accumulated difference matches, so a mismatch is a genuine contradiction.",
        complexityRationale:
            "Union by size keeps trees shallow and path compression flattens them, giving the inverse-Ackermann amortized bound per operation over n elements and m constraints. Parents, sizes, and potentials each need O(n) space.",
        uses: [
            "Checking systems of difference constraints",
            "Parity and bipartiteness tests during incremental graph updates",
            "Maintaining relative positions in equivalence classes",
        ],
        references: [
            "R. E. Tarjan, Data Structures and Network Algorithms, 1983",
            "Z. Galil, Data Structures and Algorithms for Union-Find, 1991",
        ],
        workedExample:
            "Five elements receive 0-1=1, 1-2=1, 2-3=1, and 0-4=5. After the first four constraints, 1, 2, 3, and 4 all hang under root 0 with potentials 1, 2, 3, and 5. The last constraint 3-0=2 asks for x[0] - x[3] = 2, but the accumulated difference is 0 - 3 = -3, so it is reported as the first conflict.",
    },
};

export default module;
