/**
 * mols-construction.ts - Mutually orthogonal Latin squares over a prime field.
 *
 * For a prime q, define the q - 1 squares L_a(i, j) = (a * i + j) mod q for
 * a = 1, ..., q - 1. Each L_a is Latin because fixing i or j makes the map a
 * bijection on Z_q. Two squares L_a and L_b with a != b are orthogonal: the
 * pair map (i, j) -> (a*i + j, b*i + j) is invertible since (a - b) is nonzero
 * modulo q, so all q^2 symbol pairs occur exactly once.
 *
 *   Time:  O(q^3) to fill and verify the squares
 *   Space: O(q^3) to store them
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function isPrime(value: number): boolean {
    if (value < 2) return false;
    for (let divisor = 2; divisor * divisor <= value; divisor += 1) {
        if (value % divisor === 0) return false;
    }
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { order?: number } | null) ?? {};
    let order = typeof cfg.order === "number" ? Math.trunc(cfg.order) : 5;
    order = Math.max(2, Math.min(7, order));
    while (order > 2 && !isPrime(order)) order -= 1;

    const squares: number[][][] = [];
    let grid: string[][] = Array.from({ length: order }, () => Array.from({ length: order }, () => ""));
    let states: EntityState[][] = Array.from({ length: order }, () => Array.from({ length: order }, () => "idle" as EntityState));
    let step = 0;
    let orthogonalPairs = 0;
    let pairsChecked = 0;

    const frame = (line: number, description: string, meta: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < order; row += 1) {
            for (let col = 0; col < order; col += 1) {
                const label = grid[row]?.[col] ?? "";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label,
                    value: label,
                    state: states[row]?.[col] ?? "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { order, squares: squares.length, orthogonalPairs, pairsChecked, ...meta },
        };
    };

    yield frame(0, `Construct up to ${order - 1} mutually orthogonal Latin squares of order ${order}.`, { phase: "setup" });
    step += 1;

    for (let a = 1; a < order; a += 1) {
        const square: number[][] = Array.from({ length: order }, () => Array.from({ length: order }, () => -1));
        grid = Array.from({ length: order }, () => Array.from({ length: order }, () => ""));
        states = Array.from({ length: order }, () => Array.from({ length: order }, () => "idle" as EntityState));
        yield frame(0, `Start square L_${a} for multiplier a = ${a}.`, { a });
        step += 1;

        for (let row = 0; row < order; row += 1) {
            yield frame(1, `Fill row ${row} of L_${a}.`, { a, row });
            step += 1;
            for (let col = 0; col < order; col += 1) {
                const value = (a * row + col) % order;
                square[row]![col] = value;
                grid[row]![col] = `${value}`;
                states[row]![col] = "active";
                yield frame(2, `L_${a}(${row}, ${col}) = (${a} * ${row} + ${col}) mod ${order} = ${value}.`, { a, row, col, value });
                states[row]![col] = "sorted";
                step += 1;
            }
        }
        squares.push(square);

        for (let b = 0; b < a - 1; b += 1) {
            pairsChecked += 1;
            yield frame(3, `Compare L_${a} with L_${b}.`, { a, b });
            step += 1;

            const seen = new Set<string>();
            let duplicates = 0;
            for (let row = 0; row < order; row += 1) {
                for (let col = 0; col < order; col += 1) {
                    const left = squares[b]![row]![col] as number;
                    const right = square[row]![col] as number;
                    const pair = `${left},${right}`;
                    grid[row]![col] = `(${pair})`;
                    states[row]![col] = seen.has(pair) ? "error" : "highlight";
                    if (seen.has(pair)) duplicates += 1;
                    else seen.add(pair);
                }
            }
            yield frame(4, `Form the ${order * order} symbol pairs for L_${a} and L_${b}.`, { a, b });
            step += 1;

            yield frame(5, `${seen.size} of ${order * order} pairs are distinct, ${duplicates} repeat.`, { a, b, duplicates });
            step += 1;

            if (duplicates === 0) {
                orthogonalPairs += 1;
                yield frame(6, `No repeated pair, so L_${a} and L_${b} are orthogonal.`, { a, b });
            } else {
                yield frame(6, `A repeated pair means L_${a} and L_${b} are not orthogonal.`, { a, b, duplicates });
            }
            step += 1;

            grid = square.map((row) => row.map((value) => `${value}`));
            states = square.map(() => Array.from({ length: order }, () => "sorted" as EntityState));
        }
    }

    yield frame(7, `Done: ${squares.length} Latin square(s), ${orthogonalPairs} orthogonal pair(s) out of ${pairsChecked}.`, {
        count: squares.length,
        allOrthogonal: orthogonalPairs === pairsChecked,
        squaresData: squares,
    });
}

const mod: AlgorithmModule = {
    id: "mols-construction",
    name: "Mutually Orthogonal Latin Squares",
    category: "math",
    complexity: { time: "O(q^3)", space: "O(q^3)" },
    defaultInput: { order: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "start a new square for the next multiplier a",
        "for each row i of the square",
        "for each column j, set L_a(i, j) = (a * i + j) mod q",
        "after the square is full, compare it with every earlier square",
        "for each cell, combine the two symbols into a pair",
        "count how many of the q^2 pairs are distinct",
        "all pairs distinct means the squares are orthogonal; a repeat would break it",
        "done: report the q - 1 mutually orthogonal Latin squares",
    ],
    education: {
        intuition:
            "A Latin square is an array where every row and column contains each symbol once. Two Latin squares are orthogonal when stacking them produces every ordered symbol pair exactly once. Over a prime field the formula L_a(i, j) = a*i + j produces a whole family that is pairwise orthogonal, which is why finite fields are the standard source of such designs.",
        invariants: [
            "Each completed L_a is Latin: every row and column is a permutation of 0 to q - 1.",
            "Two squares are orthogonal exactly when all q^2 stacked pairs are distinct.",
            "For prime q the construction yields q - 1 squares, the maximum possible.",
        ],
        correctness:
            "For fixed row i, j -> a*i + j is a bijection, and for fixed column j, i -> a*i + j is a bijection because a is nonzero modulo the prime q. So each L_a is Latin. For a != b, if two cell pairs (i1, j1) and (i2, j2) produced the same stacked pair, then a*(i1 - i2) + (j1 - j2) = 0 and b*(i1 - i2) + (j1 - j2) = 0; subtracting gives (a - b)*(i1 - i2) = 0, and since a - b is nonzero modulo q, i1 = i2 and then j1 = j2. Hence all pairs are distinct.",
        complexityRationale:
            "Filling q - 1 squares of q^2 cells takes O(q^3). Each of the O(q^2) square pairs is verified by scanning q^2 cells, again O(q^3). Storing the squares is O(q^3).",
        uses: [
            "Designing experiments and orthogonal arrays",
            "Constructing error-correcting codes and authentication schemes",
            "Scheduling round-robin tournaments and pairwise test suites",
        ],
        references: [
            "Bose, On the construction of sets of mutually orthogonal Latin squares, 1938",
            "Hall, Combinatorial Theory, Chapter 13",
            "OEIS A000170 is unrelated; see OEIS A001438 for the maximum number of MOLS",
        ],
        workedExample:
            "For q = 3 the two squares are L_1 with rows 012, 120, 201 and L_2 with rows 012, 201, 120. Stacking them gives nine distinct pairs such as (0,0), (1,1), (2,2), (1,2), and (2,1), so the two squares are orthogonal.",
    },
};

export default mod;
