/**
 * pfaffian-matching-count.ts - Planar Perfect-Matching Count (Kasteleyn/FKT)
 *
 * For a planar drawing, a Pfaffian orientation makes the Pfaffian of the signed
 * adjacency matrix equal, up to sign, to the number of perfect matchings. The
 * orientation is found by requiring an odd number of clockwise edges on every
 * inner face, which is a linear system over GF(2). The Pfaffian is then expanded
 * recursively, and its absolute value is the matching count.
 */
import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Point {
    label: string;
    x: number;
    y: number;
}

const signedArea = (cycle: Array<[number, number]>): number => {
    let sum = 0;
    for (let i = 0; i < cycle.length; i += 1) {
        const [x1, y1] = cycle[i] as [number, number];
        const [x2, y2] = cycle[(i + 1) % cycle.length] as [number, number];
        sum += x1 * y2 - x2 * y1;
    }
    return sum / 2;
};

/** Solve a GF(2) system and return one solution with free variables set to 0. */
const solveGF2 = (
    rows: Array<{ coeff: boolean[]; rhs: number }>,
    variables: number,
): { solution: boolean[]; pivots: number[] } | null => {
    const matrix = rows.map((row) => ({ coeff: [...row.coeff], rhs: row.rhs }));
    const pivots: number[] = [];
    let rank = 0;
    for (let col = 0; col < variables; col += 1) {
        const pivot = matrix.findIndex((row, index) => index >= rank && row.coeff[col] === true);
        if (pivot < 0) continue;
        [matrix[rank], matrix[pivot]] = [
            matrix[pivot] as (typeof matrix)[number],
            matrix[rank] as (typeof matrix)[number],
        ];
        for (let row = 0; row < matrix.length; row += 1) {
            if (row !== rank && matrix[row]?.coeff[col] === true) {
                const target = matrix[row] as (typeof matrix)[number];
                const source = matrix[rank] as (typeof matrix)[number];
                for (let c = col; c < variables; c += 1) {
                    target.coeff[c] = (target.coeff[c] ?? false) !== (source.coeff[c] ?? false);
                }
                target.rhs ^= source.rhs;
            }
        }
        pivots.push(col);
        rank += 1;
    }
    for (const row of matrix) {
        if (row.coeff.every((value) => value === false) && row.rhs === 1) return null;
    }
    const solution = Array.from({ length: variables }, () => false);
    pivots.forEach((col, index) => {
        solution[col] = (matrix[index]?.rhs ?? 0) === 1;
    });
    return { solution, pivots };
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            rows?: number;
            cols?: number;
            vertices?: Array<[string, number, number]>;
            edges?: Array<[string, string]>;
        } | null) ?? {};
    let points: Point[];
    let edgeList: Array<[string, string]>;
    if (Array.isArray(task.vertices) && Array.isArray(task.edges)) {
        points = task.vertices.map(([label, x, y]) => ({ label: String(label), x, y }));
        edgeList = task.edges.map(([u, v]) => [String(u), String(v)]);
    } else {
        const rows = Math.max(1, Math.min(4, task.rows ?? 3));
        const cols = Math.max(1, Math.min(4, task.cols ?? 4));
        points = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) points.push({ label: `${r},${c}`, x: c, y: r });
        }
        edgeList = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                if (c + 1 < cols) edgeList.push([`${r},${c}`, `${r},${c + 1}`]);
                if (r + 1 < rows) edgeList.push([`${r},${c}`, `${r + 1},${c}`]);
            }
        }
    }
    const indexOf = new Map(points.map((point, index) => [point.label, index]));
    const n = points.length;
    let step = 0;

    const nodes = (hot: Map<number, EntityState> = new Map()): VisualEntity[] =>
        points.map((point, index) => ({
            id: `node-${point.label}`,
            type: "node" as const,
            label: point.label,
            value: point.label,
            state: hot.get(index) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: point.label, x: point.x, y: point.y },
        }));

    const edges = (
        hot: Map<number, EntityState> = new Map(),
        directed: boolean[] = [],
    ): VisualEdge[] =>
        edgeList.map(([u, v], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: directed[index] === undefined ? "" : directed[index] ? "→" : "←",
            state: hot.get(index) ?? "idle",
            directed: directed[index] !== undefined,
        }));

    const frame = (
        line: number,
        description: string,
        hotNodes: Map<number, EntityState> = new Map(),
        hotEdges: Map<number, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
        directed: boolean[] = [],
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes(hotNodes),
        edges: edges(hotEdges, directed),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(
        0,
        `Planar graph with ${n} vertices and ${edgeList.length} edges; prepare a Pfaffian orientation.`,
        new Map(),
        new Map(),
        {
            vertices: n,
            edges: edgeList.length,
        },
    );

    const neighbors: Map<string, string[]> = new Map(points.map((point) => [point.label, []]));
    for (const [u, v] of edgeList) {
        neighbors.get(u)?.push(v);
        neighbors.get(v)?.push(u);
    }
    const position = new Map(points.map((point) => [point.label, point]));
    for (const point of points) {
        const list = neighbors.get(point.label) ?? [];
        list.sort((a, b) => {
            const pa = position.get(a) as Point;
            const pb = position.get(b) as Point;
            return (
                Math.atan2(pa.y - point.y, pa.x - point.x) -
                Math.atan2(pb.y - point.y, pb.x - point.x)
            );
        });
        neighbors.set(point.label, list);
    }
    yield frame(
        1,
        "Sort every vertex's neighbors by angle; this rotation system defines the embedding.",
        new Map(points.map((_, i) => [i, "active"])),
        new Map(),
        {
            vertices: n,
        },
    );

    // Enumerate faces from directed half-edges.
    const halfEdges: Array<[string, string]> = [];
    for (const [u, v] of edgeList) {
        halfEdges.push([u, v], [v, u]);
    }
    const visited = new Set<string>();
    const faces: Array<{ boundary: Array<[string, string]>; area: number }> = [];
    for (const [u, v] of halfEdges) {
        const startKey = `${u}>${v}`;
        if (visited.has(startKey)) continue;
        const boundary: Array<[string, string]> = [];
        let current: [string, string] = [u, v];
        while (!visited.has(`${current[0]}>${current[1]}`)) {
            visited.add(`${current[0]}>${current[1]}`);
            boundary.push(current);
            const [a, b] = current;
            const ring = neighbors.get(b) ?? [];
            const at = ring.indexOf(a);
            const next = ring[(at - 1 + ring.length) % ring.length] as string;
            current = [b, next];
        }
        const cycle = boundary.map(([a]) => {
            const p = position.get(a) as Point;
            return [p.x, p.y] as [number, number];
        });
        faces.push({ boundary, area: signedArea(cycle) });
    }
    for (let f = 0; f < faces.length; f += 1) {
        const face = faces[f] as { boundary: Array<[string, string]>; area: number };
        const hotEdges = new Map<number, EntityState>();
        face.boundary.forEach(([u, v]) => {
            const index = edgeList.findIndex(
                ([a, b]) => (a === u && b === v) || (a === v && b === u),
            );
            if (index >= 0) hotEdges.set(index, "path");
        });
        yield frame(
            2,
            `Face ${f}: ${face.boundary.length} boundary edges, signed area ${face.area}.`,
            new Map(),
            hotEdges,
            {
                face: f,
                area: face.area,
            },
        );
    }
    let outer = 0;
    for (let f = 1; f < faces.length; f += 1) {
        if ((faces[f]?.area ?? 0) < (faces[outer]?.area ?? 0)) outer = f;
    }
    yield frame(
        3,
        `Outer face is ${outer} (most negative signed area); the other ${faces.length - 1} faces are inner.`,
        new Map(),
        new Map(),
        {
            outer,
            faces: faces.length,
        },
    );

    // Build the GF(2) system for a Pfaffian orientation.
    const canonical = (index: number): [string, string] => {
        const [u, v] = edgeList[index] as [string, string];
        return (indexOf.get(u) ?? 0) < (indexOf.get(v) ?? 0) ? [u, v] : [v, u];
    };
    const equations: Array<{ coeff: boolean[]; rhs: number }> = [];
    for (let f = 0; f < faces.length; f += 1) {
        if (f === outer) continue;
        const coeff = Array.from({ length: edgeList.length }, () => false);
        let constant = 0;
        for (const [u, v] of faces[f]?.boundary ?? []) {
            const index = edgeList.findIndex(
                ([a, b]) => (a === u && b === v) || (a === v && b === u),
            );
            if (index < 0) continue;
            const [cu, cv] = canonical(index);
            const along = cu === u && cv === v;
            if (along) {
                constant ^= 1;
                coeff[index] = !(coeff[index] ?? false);
            } else {
                coeff[index] = !(coeff[index] ?? false);
            }
        }
        equations.push({ coeff, rhs: 1 ^ constant });
    }
    yield frame(
        4,
        `One parity equation per inner face: an odd number of clockwise edges (${equations.length} equations).`,
        new Map(),
        new Map(),
        {
            equations: equations.length,
            variables: edgeList.length,
        },
    );

    const solved = solveGF2(equations, edgeList.length);
    const orientation = solved?.solution ?? Array.from({ length: edgeList.length }, () => false);
    if (solved) {
        for (let p = 0; p < solved.pivots.length; p += 1) {
            const col = solved.pivots[p] as number;
            yield frame(
                5,
                `GF(2) pivot ${p}: edge ${col} is fixed by the face equations.`,
                new Map(),
                new Map([[col, "pivot"]]),
                {
                    pivot: col,
                },
            );
        }
    } else {
        yield frame(
            5,
            "The face system is inconsistent; no Pfaffian orientation exists for this drawing.",
            new Map(),
            new Map(),
        );
    }

    const directed: boolean[] = edgeList.map((_, index) => orientation[index] === true);
    const hotEdges = new Map<number, EntityState>();
    edgeList.forEach((_, index) => hotEdges.set(index, orientation[index] ? "sorted" : "active"));
    yield frame(
        6,
        "Fill the skew-symmetric Kasteleyn matrix: +1 along each chosen orientation.",
        new Map(),
        hotEdges,
        {
            oriented: orientation.filter(Boolean).length,
        },
        directed,
    );

    // Signed adjacency matrix.
    const A: number[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
    edgeList.forEach(([u, v], index) => {
        const i = indexOf.get(u) as number;
        const j = indexOf.get(v) as number;
        const sign = orientation[index] ? 1 : -1;
        if (i < j) {
            A[i]![j] = sign;
            A[j]![i] = -sign;
        } else {
            A[j]![i] = sign;
            A[i]![j] = -sign;
        }
    });

    const expansionFrames: VisualFrame[] = [];
    const pfaffian = (matrix: number[][], indices: number[], depth: number): number => {
        if (indices.length === 0) return 1;
        const first = indices[0] as number;
        let total = 0;
        for (let p = 1; p < indices.length; p += 1) {
            const second = indices[p] as number;
            const sign = p % 2 === 1 ? 1 : -1;
            const rest = indices.filter((_, i) => i !== 0 && i !== p);
            const value = sign * (matrix[first]?.[second] ?? 0) * pfaffian(matrix, rest, depth + 1);
            total += value;
            if (depth === 0) {
                expansionFrames.push(
                    frame(
                        7,
                        `Pfaffian term ${p}: sign ${sign} times edge ${first}-${second}, running sum ${total}.`,
                        new Map(),
                        new Map(),
                        {
                            term: p,
                            running: total,
                        },
                    ),
                );
            }
        }
        return total;
    };
    const value =
        n % 2 === 0
            ? pfaffian(
                  A,
                  Array.from({ length: n }, (_, i) => i),
                  0,
              )
            : 0;
    if (expansionFrames.length === 0) {
        expansionFrames.push(
            frame(
                7,
                "No perfect matching can exist for an odd vertex count; the Pfaffian is zero.",
                new Map(),
                new Map(),
                { running: 0 },
            ),
        );
    }
    for (const expansion of expansionFrames) yield expansion;

    yield frame(
        8,
        `Done: |Pfaffian| = ${Math.abs(value)} perfect matchings.`,
        new Map(),
        new Map(),
        {
            pfaffian: value,
            matchings: Math.abs(value),
        },
    );
}

const module: AlgorithmModule = {
    id: "pfaffian-matching-count",
    name: "Planar Matching Count (Pfaffian)",
    category: "flow",
    complexity: { time: "O(V^3 + matching terms)", space: "O(V^2)" },
    defaultInput: { rows: 3, cols: 4 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the planar drawing: vertices with coordinates and edges",
        "sort each vertex's neighbors by angle to form a rotation system",
        "trace half-edges to enumerate every face",
        "identify the outer face by its signed area",
        "set up parity equations: odd clockwise edges per inner face",
        "solve the system over GF(2) for edge orientations",
        "fill the skew-symmetric Kasteleyn matrix",
        "expand the Pfaffian over perfect matchings",
        "done: absolute Pfaffian counts perfect matchings",
    ],
    education: {
        intuition:
            "Counting perfect matchings in a planar graph looks exponential, but a clever signing of the adjacency matrix makes the terms of the Pfaffian all have the same sign. The signing is an orientation of the edges chosen so that every inner face has an odd number of clockwise edges. Then the Pfaffian, a signed sum over perfect matchings, collapses to plus or minus their count.",
        invariants: [
            "The rotation system orders the edges around each vertex exactly as drawn.",
            "Every directed half-edge belongs to exactly one face, and the outer face has the opposite orientation.",
            "The Pfaffian orientation satisfies the odd-clockwise parity on every inner face.",
            "The skew-symmetric matrix has A[i][j] = -A[j][i] and nonzero entries only on edges.",
        ],
        correctness:
            "Kasteleyn proved that a Pfaffian orientation makes every alternating cycle have an odd number of edges oriented in each direction, so all perfect matchings contribute the same sign to the Pfaffian. The Pfaffian is therefore plus or minus the number of perfect matchings, and its absolute value is the count. The orientation exists for any planar graph and is found by solving the face parity system, which is linear over GF(2).",
        complexityRationale:
            "Sorting rotations takes O(E log E), face tracing O(E), and Gaussian elimination on at most E variables O(E^3) in the worst case. Expanding the Pfaffian costs one recursive term per matching, which is exponential in V in this teaching implementation; production FKT computes a determinant in O(V^3) instead. Space is O(V^2) for the matrix.",
        uses: [
            "Counting domino tilings of planar regions",
            "Dimer models in statistical physics",
            "Partition functions of planar Ising models",
        ],
        references: [
            'P. W. Kasteleyn, "Dimer Statistics and Phase Transitions", Journal of Mathematical Physics, 1963',
            'M. E. Fisher, "Statistical Mechanics of Dimers on a Plane Lattice", Physical Review, 1961',
            "S. Lovasz and M. D. Plummer, Matching Theory, Chapter on Pfaffian orientations",
        ],
        workedExample:
            "A 3 by 4 grid has 12 vertices and 17 edges. Its 7 faces give 6 parity equations. Solving them orients the edges, and expanding the 12 by 12 Pfaffian sums signed terms over all perfect matchings. The terms agree in sign, and the absolute value is 11, the number of domino tilings of a 3 by 4 board.",
    },
};

export default module;
