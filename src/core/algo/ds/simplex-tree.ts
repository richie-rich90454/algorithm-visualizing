/**
 * simplex-tree.ts - Simplex Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A simplex tree stores a simplicial complex as a trie. Each node represents a
 * simplex whose vertices are read along the path from the root, kept in
 * increasing order, so a simplex has exactly one path. Every node also stores a
 * filtration value, the time at which the simplex appears. Because a complex is
 * closed under taking faces, inserting a simplex means inserting all of its
 * faces as well. The structure supports membership, face and coface queries,
 * and dimension counts, and it is the standard container for persistent
 * homology computations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(size of the simplex times its faces) per insertion
 *   Space: O(number of simplices)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each trie node is a simplex; the path spells its sorted vertices.
 *   - The chain being inserted is YELLOW (comparing).
 *   - Newly created nodes are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Children always have larger vertex labels than their parent.
 *   - A node at depth d is a simplex of dimension d - 1.
 *   - Filtration values are non-increasing down the trie.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface SimplexNode {
    vertex: number;
    filtration: number;
    children: Map<number, SimplexNode>;
}

interface SimplexInput {
    vertices: number[];
    filtration: number;
}

/**
 * The Simplex Tree generator.
 *
 * @param input `{ simplices }` - simplices with filtration values. Faces that
 *        are missing are inserted automatically.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { simplices?: SimplexInput[] } | null) ?? {};
    const simplices: SimplexInput[] = task.simplices ?? [
        { vertices: [0], filtration: 0 },
        { vertices: [1], filtration: 1 },
        { vertices: [2], filtration: 2 },
        { vertices: [0, 1], filtration: 3 },
        { vertices: [1, 2], filtration: 4 },
        { vertices: [0, 2], filtration: 5 },
        { vertices: [0, 1, 2], filtration: 6 },
        { vertices: [1, 2, 3], filtration: 8 },
    ];

    const root: SimplexNode = { vertex: -1, filtration: 0, children: new Map() };
    let step = 0;
    let highlight = new Set<string>();
    let fresh = new Set<string>();

    const collect = (): Array<{ path: number[]; node: SimplexNode }> => {
        const out: Array<{ path: number[]; node: SimplexNode }> = [];
        const walk = (node: SimplexNode, path: number[]): void => {
            out.push({ path, node });
            for (const [vertex, child] of [...node.children.entries()].sort((a, b) => a[0] - b[0])) {
                walk(child, [...path, vertex]);
            }
        };
        walk(root, []);
        return out;
    };

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const entries = collect();
        const entities: VisualEntity[] = entries.map(({ path, node }) => ({
            id: path.length === 0 ? "s-root" : `s-${path.join("-")}`,
            type: "node" as const,
            label: path.length === 0 ? "root" : String(node.vertex),
            value: path.length === 0 ? "root" : path.join(","),
            state: highlight.has(path.join(","))
                ? fresh.has(path.join(","))
                    ? ("sorted" as const)
                    : ("comparing" as const)
                : ("unvisited" as const),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                depth: path.length,
                filtration: node.filtration,
                simplex: path.join(","),
            },
        }));
        const edges: VisualEdge[] = [];
        for (const { path } of entries) {
            if (path.length === 0) {
                continue;
            }
            const parent = path.slice(0, -1);
            edges.push({
                id: `e-${parent.join("-") || "root"}-${path.join("-")}`,
                sourceId: parent.length === 0 ? "s-root" : `s-${parent.join("-")}`,
                targetId: `s-${path.join("-")}`,
                label: "",
                state: "idle",
                directed: true,
            });
        }
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { simplices: entries.length - 1, ...extra },
        };
    };

    // Frame 0: only the root exists.
    yield frame(0, "Start with an empty simplex tree: a single root node.");
    step += 1;

    const contains = (vertices: number[]): boolean => {
        let node = root;
        for (const vertex of vertices) {
            const child = node.children.get(vertex);
            if (!child) {
                return false;
            }
            node = child;
        }
        return true;
    };

    const insert = (vertices: number[], filtration: number): { created: number } => {
        let node = root;
        let created = 0;
        const path: number[] = [];
        for (const vertex of vertices) {
            path.push(vertex);
            let child = node.children.get(vertex);
            if (!child) {
                child = { vertex, filtration, children: new Map() };
                node.children.set(vertex, child);
                fresh.add(path.join(","));
                created += 1;
            } else if (filtration < child.filtration) {
                child.filtration = filtration;
            }
            node = child;
        }
        return { created };
    };

    for (const simplex of simplices) {
        const sorted = [...simplex.vertices].sort((a, b) => a - b);
        highlight = new Set<string>();
        fresh = new Set<string>();
        yield frame(1, `Insert simplex (${sorted.join(",")}) with filtration ${simplex.filtration}.`);
        step += 1;

        yield frame(2, `Sort its vertices: [${sorted.join(", ")}].`);
        step += 1;

        const { created } = insert(sorted, simplex.filtration);
        highlight = new Set<string>([sorted.join(",")]);
        yield frame(
            3,
            `Walked the trie chain for (${sorted.join(",")}), creating ${created} new node(s).`,
        );
        step += 1;

        yield frame(
            4,
            `Filtration of (${sorted.join(",")}) is ${simplex.filtration}; faces keep the minimum value.`,
        );
        step += 1;

        // Insert every missing proper face, smallest first.
        const missing: number[][] = [];
        const total = 1 << sorted.length;
        for (let mask = 1; mask < total - 1; mask += 1) {
            const face: number[] = [];
            for (let bit = 0; bit < sorted.length; bit += 1) {
                if (mask & (1 << bit)) {
                    face.push(sorted[bit] as number);
                }
            }
            if (!contains(face)) {
                missing.push(face);
            }
        }
        missing.sort((a, b) => a.length - b.length || a.join(",").localeCompare(b.join(",")));

        if (missing.length === 0) {
            highlight = new Set<string>();
            yield frame(5, `All faces of (${sorted.join(",")}) are already present.`);
            step += 1;
        } else {
            for (const face of missing) {
                insert(face, simplex.filtration);
                highlight = new Set<string>([face.join(",")]);
                yield frame(
                    5,
                    `Face (${face.join(",")}) was missing - inserted it with filtration ${simplex.filtration}.`,
                );
                step += 1;
            }
        }
    }

    highlight = new Set<string>();
    fresh = new Set<string>();
    const entries = collect();
    const counts: number[] = [];
    for (const { path } of entries) {
        if (path.length === 0) {
            continue;
        }
        const dimension = path.length - 1;
        counts[dimension] = (counts[dimension] ?? 0) + 1;
    }
    const euler = counts.reduce((sum, count, dimension) => sum + (dimension % 2 === 0 ? count : -count), 0);

    yield frame(
        6,
        `Simplex counts by dimension [${counts.join(", ")}] give Euler characteristic ${euler}.`,
        { counts: counts.slice(), euler },
    );
    step += 1;

    yield frame(
        7,
        `Simplex tree complete - ${entries.length - 1} simplex(es), Euler characteristic ${euler}.`,
        { counts: counts.slice(), euler },
    );
}

/** The Simplex Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A simplicial complex is a set of vertices, edges, triangles, and higher pieces closed under taking faces. The simplex tree stores it as a trie whose path to a node lists the simplex's vertices in increasing order. Inserting a simplex walks or creates that path and then ensures all of its faces exist, so the closed-complex invariant is maintained automatically.",
        invariants: [
            "Every node's children have vertex labels larger than the node's own label.",
            "A node at depth d represents a simplex of dimension d - 1.",
            "If a simplex is present, every one of its faces is present.",
            "Filtration values never increase from parent to child.",
        ],
        correctness:
            "Because vertices are sorted and children only hold larger labels, each simplex has exactly one path, so membership is a single trie walk. The closure step inserts every missing subset of a new simplex, and by induction over subset size all of their faces are present too. The result is a closed complex, and depth counts give exact simplex counts per dimension.",
        complexityRationale:
            "Inserting a simplex touches one node per vertex, and closure considers 2^d - 2 faces for a simplex of dimension d, so the cost is exponential in the simplex size but linear in the number of stored simplices. The trie stores one node per distinct simplex, which is O(number of simplices) space.",
        uses: [
            "Persistent homology and topological data analysis",
            "Mesh and cell-complex representation",
            "Computing Betti numbers and Euler characteristic of finite complexes",
        ],
        references: [
            "Boissonnat and Maria, \"The Simplex Tree: An Efficient Data Structure for General Simplicial Complexes\", Algorithmica 2014",
            "Edelsbrunner and Harer, Computational Topology: An Introduction, 2010",
        ],
        workedExample:
            "Inserting (0,1,2) with filtration 6 walks root -> 0 -> 1 -> 2. If the faces (0,2) and (1,2) are missing, closure inserts them with filtration 6. The final complex has 3 vertices, 3 edges, and 1 triangle, so the Euler characteristic is 3 - 3 + 1 = 1.",
    },
    id: "simplex-tree",
    name: "Simplex Tree",
    category: "data-structures",
    complexity: { time: "O(2^d) per simplex", space: "O(simplices)" },
    defaultInput: {
        simplices: [
            { vertices: [0], filtration: 0 },
            { vertices: [1], filtration: 1 },
            { vertices: [2], filtration: 2 },
            { vertices: [0, 1], filtration: 3 },
            { vertices: [1, 2], filtration: 4 },
            { vertices: [0, 2], filtration: 5 },
            { vertices: [0, 1, 2], filtration: 6 },
            { vertices: [1, 2, 3], filtration: 8 },
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "initialize the root of the simplex trie",
        "for each simplex with vertices and filtration",
        "sort the simplex's vertices in increasing order",
        "walk the trie chain, creating missing child nodes",
        "set each node's filtration to the minimum seen",
        "ensure every face exists, inserting missing faces",
        "count simplices by dimension and compute Euler characteristic",
        "done: the simplex tree represents the closed complex",
    ],
};

export default module;
