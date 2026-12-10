/**
 * persistent-homology-matrix-reduction.ts – Persistent homology by boundary
 * matrix reduction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A filtration is a growing sequence of simplicial complexes. Each simplex
 * has a filtration value and a dimension. The boundary matrix ∂ has one
 * column per simplex and a 1 in row i of column j when simplex i is a facet
 * of simplex j. Everything is computed over GF(2), so addition is symmetric
 * difference (XOR).
 *
 * The standard reduction clears each column with earlier columns that share
 * its pivot (its lowest 1). A column that reduces to zero creates a homology
 * class; a column with pivot r kills the class born at simplex r. The pairs
 * (r, j) are the finite bars of the persistence barcode, and unpaired creators
 * give infinite bars.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m³) worst case for m simplices, often far less in practice
 *   Space: O(m²) for the matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matrix entries are CELLS at (row = simplex, col = simplex).
 *   - The column being reduced is YELLOW (comparing) with a PINK pivot.
 *   - The column being added in is BLUE (active).
 *   - Finished entries are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every pivot row is unique across the reduced matrix.
 *   - Each simplex appears in at most one pair.
 *   - The Betti numbers reconstructed from the barcode match the ranks of
 *     the boundary matrices at every filtration value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SimplexInput {
    vertices: number[];
    value: number;
}

interface Simplex {
    vertices: number[];
    dim: number;
    value: number;
    key: string;
}

const DEFAULT_SIMPLICES: SimplexInput[] = [
    { vertices: [0], value: 0 },
    { vertices: [1], value: 0.5 },
    { vertices: [2], value: 1 },
    { vertices: [0, 1], value: 1.5 },
    { vertices: [1, 2], value: 2 },
    { vertices: [0, 2], value: 2.5 },
    { vertices: [0, 1, 2], value: 3 },
];

function keyOf(vertices: number[]): string {
    return [...vertices].sort((a, b) => a - b).join("-");
}

function xorColumns(a: number[], b: number[]): number[] {
    const result = new Set(a);
    for (const value of b) {
        if (result.has(value)) {
            result.delete(value);
        } else {
            result.add(value);
        }
    }
    return [...result].sort((p, q) => p - q);
}

/**
 * The matrix-reduction generator.
 *
 * @param input `{ simplices }` – vertices and filtration values.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { simplices?: SimplexInput[] } | null) ?? {};
    const raw = Array.isArray(task.simplices) && task.simplices.length > 0 ? task.simplices : DEFAULT_SIMPLICES;
    const simplices: Simplex[] = raw.map((entry) => {
        const vertices = [...entry.vertices].map(Number).sort((a, b) => a - b);
        return { vertices, dim: vertices.length - 1, value: Number(entry.value), key: keyOf(vertices) };
    });
    simplices.sort(
        (p, q) =>
            p.value - q.value ||
            p.dim - q.dim ||
            p.key.localeCompare(q.key),
    );
    const m = simplices.length;
    const indexByKey = new Map<string, number>();
    simplices.forEach((simplex, index) => indexByKey.set(simplex.key, index));

    const columns: number[][] = simplices.map((simplex) => {
        if (simplex.dim === 0) {
            return [];
        }
        const facets: number[] = [];
        for (let skip = 0; skip < simplex.vertices.length; skip += 1) {
            const facet = simplex.vertices.filter((_, position) => position !== skip);
            const index = indexByKey.get(keyOf(facet));
            if (index !== undefined) {
                facets.push(index);
            }
        }
        return [...new Set(facets)].sort((a, b) => a - b);
    });

    const name = (index: number): string => {
        const simplex = simplices[index];
        return simplex ? `d${simplex.dim}:(${simplex.vertices.join(",")})@${simplex.value}` : `#${index}`;
    };

    let step = 0;
    const cellsFor = (
        matrix: number[][],
        currentColumn: number,
        pivotRow: number,
        otherColumn: number,
    ): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        matrix.forEach((column, j) => {
            for (const i of column) {
                let state: EntityState = "visited";
                if (j === currentColumn) {
                    state = i === pivotRow ? "pivot" : "comparing";
                } else if (j === otherColumn) {
                    state = "active";
                }
                cells.push({
                    id: `m-${i}-${j}`,
                    type: "cell" as const,
                    label: "1",
                    value: 1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: j },
                });
            }
        });
        return cells;
    };

    const frame = (
        line: number,
        description: string,
        entities: VisualEntity[],
        meta: Record<string, number | string | boolean | number[][]>,
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "matrix",
        meta,
    });

    const listing: VisualEntity[] = simplices.map((simplex, index) => ({
        id: `s-${index}`,
        type: "cell" as const,
        label: name(index),
        value: index,
        state: "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, value: simplex.value, dim: simplex.dim },
    }));

    yield frame(0, `Order ${m} simplices by filtration value.`, listing, {
        simplices: m,
    });
    step += 1;

    yield frame(1, "Build the boundary matrix over GF(2).", cellsFor(columns, -1, -1, -1), {
        entries: columns.reduce((sum, column) => sum + column.length, 0),
    });
    step += 1;

    const lowToColumn = new Map<number, number>();
    const pairs: Array<[number, number]> = [];

    for (let j = 0; j < m; j += 1) {
        yield frame(2, `Reduce column ${j} (${name(j)}).`, cellsFor(columns, j, -1, -1), {
            column: j,
            entries: columns[j]?.length ?? 0,
        });
        step += 1;

        let column = columns[j] ?? [];
        while (column.length > 0) {
            const low = Math.max(...column);
            const other = lowToColumn.get(low);
            if (other === undefined) {
                yield frame(3, `Pivot row ${low} is new; stop clearing.`, cellsFor(columns, j, low, -1), {
                    column: j,
                    low,
                });
                step += 1;
                break;
            }
            yield frame(
                3,
                `Pivot row ${low} already used by column ${other}; eliminate.`,
                cellsFor(columns, j, low, other),
                { column: j, low, other },
            );
            step += 1;

            column = xorColumns(column, columns[other] ?? []);
            columns[j] = column;
            yield frame(4, `Column ${j} ← column ${j} + column ${other}.`, cellsFor(columns, j, -1, other), {
                column: j,
                other,
                entries: column.length,
            });
            step += 1;
        }

        if (column.length > 0) {
            const low = Math.max(...column);
            lowToColumn.set(low, j);
            pairs.push([low, j]);
            yield frame(5, `Record pair (${name(low)}) → (${name(j)}).`, cellsFor(columns, j, low, -1), {
                birth: low,
                death: j,
            });
            step += 1;
        }
    }

    const deaths = new Set(pairs.map(([, death]) => death));
    const births = new Set(pairs.map(([birth]) => birth));
    const essential: Array<[number, number]> = [];
    for (let index = 0; index < m; index += 1) {
        const zero = (columns[index]?.length ?? 0) === 0;
        if (zero && !births.has(index) && !deaths.has(index)) {
            essential.push([simplices[index]?.dim ?? 0, index]);
        }
    }

    const barcodeCells: VisualEntity[] = [];
    pairs.forEach(([birth, death], index) => {
        barcodeCells.push({
            id: `bar-${index}`,
            type: "cell" as const,
            label: `H${simplices[birth]?.dim ?? 0} [${simplices[birth]?.value ?? 0}, ${simplices[death]?.value ?? 0})`,
            value: index,
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        });
    });
    essential.forEach(([dim, index], offset) => {
        barcodeCells.push({
            id: `ess-${index}`,
            type: "cell" as const,
            label: `H${dim} [${simplices[index]?.value ?? 0}, ∞)`,
            value: offset,
            state: "path",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: offset },
        });
    });

    yield frame(
        6,
        `Unpaired creators give ${essential.length} essential class(es).`,
        barcodeCells,
        {
            essential: essential.map(([dim, index]) => [dim, simplices[index]?.value ?? 0]),
        },
    );
    step += 1;

    yield frame(7, `Done: ${pairs.length} finite bar(s), ${essential.length} infinite bar(s).`, barcodeCells, {
        pairs: pairs.map(([birth, death]) => [
            simplices[birth]?.dim ?? 0,
            simplices[birth]?.value ?? 0,
            simplices[death]?.value ?? 0,
        ]),
        essential: essential.map(([dim, index]) => [dim, simplices[index]?.value ?? 0]),
    });
}

/** The persistent homology module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Track when holes appear and disappear as a shape grows. Represent the growing complex as a matrix whose columns are simplices and whose entries record which lower simplices bound them. Clearing columns against earlier ones exposes, for each column, either a new class or the exact class it kills.",
        invariants: [
            "After reduction, no two columns share the same pivot row.",
            "Adding an earlier column to a later one does not change the represented chain complex, only its basis.",
            "A pivot pair always links a lower-index birth simplex to a higher-index death simplex.",
        ],
        correctness:
            "Column operations over GF(2) correspond to changing the basis of the chain groups, which preserves the homology of every prefix of the filtration. When column j reduces to zero its boundary is already a boundary of earlier simplices, so it creates a new class. Otherwise its pivot r is the youngest unpaired simplex in its boundary, so the class born at r cannot survive past j. Every class is therefore created once and either killed once or left unpaired.",
        complexityRationale:
            "There are m columns, and a column can be XORed with up to O(m) earlier columns of length O(m), so the worst case is O(m³) arithmetic operations. The matrix stores O(m²) bits.",
        uses: [
            "Detecting loops and voids in point-cloud data",
            "Topological simplification of meshes and images",
            "Feature tracking in time-series and sensor data",
        ],
        references: [
            "Edelsbrunner, Letscher and Zomorodian, Topological Persistence and Simplification, Discrete & Computational Geometry 28 (2002)",
            "Zomorodian and Carlsson, Computing Persistent Homology, Discrete & Computational Geometry 33 (2005)",
        ],
        workedExample:
            "For a triangle whose vertices appear at 0, 0.5 and 1, edges at 1.5, 2 and 2.5, and face at 3, the barcode is H0 [0.5, 1.5), H0 [1, 2), H1 [2.5, 3), plus one infinite H0 bar. At time 3 the complex is a filled disk, so only the connected component remains.",
    },

    id: "persistent-homology-matrix-reduction",
    name: "Persistent Homology (Matrix Reduction)",
    category: "geometry",
    complexity: { time: "O(m³)", space: "O(m²)" },
    defaultInput: { simplices: DEFAULT_SIMPLICES },
    visualType: "matrix",
    run,
    pseudocode: [
        "order simplices by filtration value",
        "build the boundary matrix over GF(2)",
        "for each column j in order",
        "while column j has a pivot already used by an earlier column",
        "add the earlier column into column j",
        "record the pivot pair (birth, death)",
        "unpaired columns are essential classes",
        "done: pairs form the persistence barcode",
    ],
};

export default module;
