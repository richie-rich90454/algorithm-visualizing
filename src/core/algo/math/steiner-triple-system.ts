/**
 * steiner-triple-system.ts - Build the Steiner triple system on 9 points.
 *
 * A Steiner triple system STS(v) partitions the pairs of v points into
 * triples: every triple covers three pairs and every pair appears in exactly
 * one triple. For v = 9 we can use the affine plane over the integers mod 3:
 * the nine points are a 3x3 grid and the triples are its lines. There are four
 * directions up to sign, and each direction contributes three parallel lines.
 *
 *   Time:  O(v²) for v points
 *   Space: O(v²) for the triples
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const SIDE = 3;
const POINTS = SIDE * SIDE;
const DIRECTIONS: Array<[number, number]> = [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, 2],
];

function mod3(value: number): number {
    return ((value % SIDE) + SIDE) % SIDE;
}

function pointAt(x: number, y: number): number {
    return y * SIDE + x;
}

function addPoint(point: number, direction: [number, number]): number {
    const x = point % SIDE;
    const y = Math.floor(point / SIDE);
    return pointAt(mod3(x + direction[0]), mod3(y + direction[1]));
}

function pairKey(a: number, b: number): string {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    void input;
    const pointCount = POINTS;

    const triples: number[][] = [];
    const pairs = new Set<string>();
    let candidate: number[] | null = null;
    let step = 0;

    const countPairs = (): number => pairs.size;
    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        triples.forEach((triple, row) => {
            triple.forEach((point, col) => entities.push(cell(row, col, `${point}`, row === triples.length - 1 ? "active" : "sorted")));
        });
        if (candidate) {
            candidate.forEach((point, col) => entities.push(cell(triples.length, col, `${point}`, "comparing")));
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                pointCount,
                triples: triples.length,
                pairsCovered: countPairs(),
                complete: countPairs() === (POINTS * (POINTS - 1)) / 2 && triples.length === (POINTS * (POINTS - 1)) / 6,
                ...meta,
            },
        };
    };

    yield frame("Three-by-three grid of nine points.", 0);
    step += 1;
    yield frame("Four line directions: horizontal, vertical, and the two diagonals.", 1, {
        directions: DIRECTIONS.map(([dx, dy]) => `${dx},${dy}`),
    });
    step += 1;

    for (const direction of DIRECTIONS) {
        yield frame(`Direction (${direction[0]}, ${direction[1]}).`, 2);
        step += 1;
        yield frame("Scan every point as a possible start of a line.", 3);
        step += 1;
        for (let point = 0; point < pointCount; point += 1) {
            const second = addPoint(point, direction);
            const third = addPoint(second, direction);
            candidate = [point, second, third];
            yield frame(`The line through ${point} is {${candidate.join(", ")}}.`, 4);
            step += 1;
            const smallest = Math.min(...candidate);
            yield frame(`Smallest point is ${smallest}; keep only when it equals ${point}.`, 5);
            step += 1;
            if (smallest === point) {
                triples.push(candidate);
                pairs.add(pairKey(candidate[0] as number, candidate[1] as number));
                pairs.add(pairKey(candidate[1] as number, candidate[2] as number));
                pairs.add(pairKey(candidate[0] as number, candidate[2] as number));
                candidate = null;
                yield frame("Add this triple to the system.", 6);
                step += 1;
            }
        }
        candidate = null;
    }

    yield frame("Done: every pair of points lies in exactly one triple.", 7, {
        triplesList: triples.map((triple) => triple.slice()) as MetaValue[],
    });
}

const module: AlgorithmModule = {
    id: "steiner-triple-system",
    name: "Steiner Triple System",
    category: "math",
    complexity: { time: "O(v²)", space: "O(v²)" },
    defaultInput: { points: 9 },
    visualType: "grid",
    run,
    pseudocode: [
        "v ← 9 points arranged on a 3×3 grid",
        "directions ← the four line slopes (1,0), (0,1), (1,1), (1,2)",
        "for each direction d:",
        "for each point p:",
        "the line through p is {p, p+d, p+2d}",
        "keep the line only once by requiring p to be its smallest point",
        "add the triple to the system",
        "done: 12 triples, every pair in exactly one",
    ],
    education: {
        intuition:
            "Think of the nine points as cells of a tic-tac-toe board. Straight lines in four directions each contain three points, and every pair of points lies on exactly one such line. Collecting those lines gives a Steiner triple system: a way to group all pairs into disjoint triples.",
        invariants: [
            "Every stored triple contains three distinct points.",
            "A pair of points is inserted at most once because each line is accepted for exactly one starting point.",
            "After all directions are processed the pair set has 36 entries, one per pair.",
        ],
        correctness:
            "In the affine plane over Z3 any two points determine exactly one line, and each line has three points. The scan enumerates every line three times, once from each of its points, so keeping only the line whose start is the smallest point selects each line once. Therefore every pair appears in exactly one accepted triple, which is the defining property of a Steiner triple system.",
        complexityRationale:
            "There are four directions and v starting points per direction, so the loop runs O(v) times; recording each triple and its pairs costs O(v) more per accepted line, for O(v²) total work. The triples and the pair set each hold O(v²) entries.",
        uses: [
            "Designing balanced experimental blocks",
            "Constructing error-correcting codes and covering designs",
            "Teaching finite geometry and combinatorial designs",
        ],
        references: [
            "Kirkman, On a problem in combinatorics, Cambridge and Dublin Mathematical Journal, 1847",
            "Colbourn and Dinitz, Handbook of Combinatorial Designs, 2006",
        ],
        workedExample:
            "The horizontal lines are {0,1,2}, {3,4,5}, and {6,7,8}. The pair {0,1} appears in the first, and no other horizontal, vertical, or diagonal line contains both 0 and 1.",
    },
};

export default module;
