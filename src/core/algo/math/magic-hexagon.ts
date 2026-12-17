/**
 * magic-hexagon.ts - Fill an order-3 magic hexagon with the numbers 1 to 19.
 *
 * The hexagon has 19 cells arranged in rows of 3, 4, 5, 4, 3 and 15 straight
 * lines, five in each of three directions. Every line must sum to the magic
 * constant 38, which is forced because the five rows cover all 19 cells and
 * 1 + 2 + ... + 19 = 190 = 5 * 38. The module places numbers in a fixed cell
 * order that completes lines as early as possible and prunes a branch as soon
 * as some line can no longer reach 38 given the smallest or largest remaining
 * numbers.
 *
 *   Time:  exponential in the worst case, small with line bounds
 *   Space: O(1) beyond the 19-cell board
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface HexCell {
    row: number;
    col: number;
}

const RADIUS = 2;
const MAGIC = 38;

function buildCells(): HexCell[] {
    const out: HexCell[] = [];
    for (let y = -RADIUS; y <= RADIUS; y += 1) {
        for (let x = -RADIUS; x <= RADIUS; x += 1) {
            if (Math.abs(x + y) <= RADIUS) out.push({ row: y + RADIUS, col: x + RADIUS });
        }
    }
    return out.sort((a, b) => a.row - b.row || a.col - b.col);
}

function buildLines(cells: HexCell[]): number[][] {
    const lines: number[][] = [];
    const directions = [
        (cell: HexCell) => cell.col - RADIUS,
        (cell: HexCell) => cell.row - RADIUS,
        (cell: HexCell) => cell.col + cell.row - 2 * RADIUS,
    ];
    for (const coordinate of directions) {
        for (let value = -RADIUS; value <= RADIUS; value += 1) {
            const line: number[] = [];
            cells.forEach((cell, index) => {
                if (coordinate(cell) === value) line.push(index);
            });
            if (line.length > 1) lines.push(line);
        }
    }
    return lines;
}

/**
 * Greedy static order: repeatedly take the cell that most often sits in a
 * line which is one or two cells away from being complete.
 */
function buildOrder(lines: number[][], cellLines: number[][]): number[] {
    const order: number[] = [];
    const chosen = new Set<number>();
    while (order.length < cellLines.length) {
        let best = -1;
        let bestScore = -1;
        for (let cell = 0; cell < cellLines.length; cell += 1) {
            if (chosen.has(cell)) continue;
            let score = 0;
            for (const lineIndex of cellLines[cell] as number[]) {
                const open = (lines[lineIndex] as number[]).filter((item) => !chosen.has(item)).length;
                score += open === 1 ? 100 : open === 2 ? 10 : open === 3 ? 1 : 0;
            }
            if (score > bestScore) {
                bestScore = score;
                best = cell;
            }
        }
        chosen.add(best);
        order.push(best);
    }
    return order;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    void input;
    const cells = buildCells();
    const lines = buildLines(cells);
    const cellLines = cells.map((_, cell) =>
        lines.map((line, index) => ({ line, index })).filter((entry) => entry.line.includes(cell)).map((entry) => entry.index));
    const order = buildOrder(lines, cellLines);
    const values = Array.from({ length: cells.length }, () => 0);
    const used = Array.from({ length: 20 }, () => false);
    let currentCell = -1;
    let step = 0;
    let placed = 0;
    let pruned = 0;
    let solved = false;

    const frame = (line: number, description: string, meta: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = cells.map((cell, index) => ({
            id: `cell-${index}`,
            type: "cell" as const,
            label: (values[index] ?? 0) > 0 ? `${values[index]}` : "",
            value: values[index] ?? 0,
            state: (index === currentCell ? "active" : (values[index] ?? 0) > 0 ? "sorted" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: cell.row, col: cell.col, index },
        }));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { placed, pruned, values: values.slice(), ...meta },
        };
    };

    yield frame(0, `Place 1 to 19 in ${cells.length} hexagonal cells so each of ${lines.length} lines sums to ${MAGIC}.`, { phase: "setup" });
    step += 1;

    // Cap the animation: the search visits far more nodes than a viewer needs,
    // and the final summary frame is always emitted after this budget.
    const budget = 1200;
    function* emit(line: number, description: string, meta: Record<string, MetaValue> = {}): Generator<VisualFrame, void, unknown> {
        if (step >= budget) return;
        yield frame(line, description, meta);
        step += 1;
    }

    function* search(depth: number): Generator<VisualFrame, boolean, unknown> {
        if (depth === cells.length) {
            solved = true;
            return true;
        }
        const index = order[depth] as number;
        currentCell = index;
        yield* emit(1, `Visit cell ${index} at row ${cells[index]?.row}, column ${cells[index]?.col}.`);

        for (let value = 1; value <= 19; value += 1) {
            if (used[value]) continue;
            yield* emit(2, `Try the number ${value}.`, { value });

            values[index] = value;
            used[value] = true;
            placed += 1;

            let ok = true;
            let tightest: { sum: number; open: number; low: number; high: number; ok: boolean } | null = null;
            for (const lineIndex of cellLines[index] as number[]) {
                let sum = 0;
                let open = 0;
                for (const cellIndex of lines[lineIndex] as number[]) {
                    if ((values[cellIndex] ?? 0) > 0) sum += values[cellIndex] as number;
                    else open += 1;
                }
                const pool: number[] = [];
                for (let candidate = 1; candidate <= 19; candidate += 1) if (!used[candidate]) pool.push(candidate);
                const low = pool.slice(0, open).reduce((total, item) => total + item, 0);
                const high = pool.slice(pool.length - open).reduce((total, item) => total + item, 0);
                const lineOk = sum + low <= MAGIC && sum + high >= MAGIC;
                const check = { sum, open, low, high, ok: lineOk };
                if (!tightest || !lineOk || high - low < tightest.high - tightest.low) tightest = check;
                if (!lineOk) {
                    ok = false;
                    break;
                }
            }

            if (tightest) {
                yield* emit(3, `A line through the cell can still reach ${tightest.sum + tightest.low} to ${tightest.sum + tightest.high}.`, {
                    low: tightest.sum + tightest.low,
                    high: tightest.sum + tightest.high,
                });
            }

            if (!ok) {
                pruned += 1;
                yield* emit(4, `That range excludes ${MAGIC}, so prune this branch.`, { value });
            } else {
                yield* emit(4, `Every line through the cell can still reach ${MAGIC}; go deeper.`, { value });
                if (yield* search(depth + 1)) return true;
            }

            values[index] = 0;
            used[value] = false;
            placed -= 1;
            yield* emit(2, `Undo ${value} and try the next number.`, { value });
        }

        currentCell = -1;
        return false;
    }

    yield* search(0);

    currentCell = -1;
    yield frame(5, solved
        ? `Done: every line sums to ${MAGIC}.`
        : "Done: no arrangement satisfies every line.", {
        solved,
        solution: values.slice(),
        linesChecked: lines.length,
    });
}

const mod: AlgorithmModule = {
    id: "magic-hexagon",
    name: "Magic Hexagon",
    category: "math",
    complexity: { time: "exponential worst case, pruned in practice", space: "O(1)" },
    defaultInput: {},
    visualType: "grid",
    run,
    pseudocode: [
        "order the 19 cells and list the 15 straight lines",
        "take the next cell in that order",
        "try the next unused number, undoing the previous placement",
        "place it and check every line through this cell",
        "if a line can still reach 38 continue deeper, otherwise prune the branch",
        "done: report the completed hexagon",
    ],
    education: {
        intuition:
            "The magic hexagon is a small constraint puzzle with a rich structure. Rather than trying 19 factorial arrangements, place numbers one cell at a time and watch the lines that pass through the placed cell. Once a line's partial sum plus the smallest possible remaining numbers already exceeds 38, no completion can fix it, so the whole subtree is abandoned.",
        invariants: [
            "Every placed number is distinct and lies between 1 and 19.",
            "For every line, the current sum plus the smallest remaining numbers is at most 38.",
            "For every line, the current sum plus the largest remaining numbers is at least 38.",
        ],
        correctness:
            "The bounds are optimistic: a line's final sum lies between its current sum plus the smallest possible fill and its current sum plus the largest possible fill. If 38 is outside that interval the line can never be completed, so pruning is safe. If a branch is not pruned, the search tries every legal number for the cell and recurses, so when the last cell is filled every line has been checked against 38 exactly. Completeness follows because every arrangement is reachable by some sequence of placements.",
        complexityRationale:
            "There are at most 19 factorial arrangements, but line bounds cut the tree to a small fraction of that. Each placement touches at most five lines and the remaining-number sums are computed over at most 19 values, so the per-node work is constant. The board and the used-number flags need constant space.",
        uses: [
            "Teaching backtracking and constraint bounds",
            "Benchmarking magic-sum and polygon puzzle solvers",
            "Demonstrating how arithmetic bounds prune a search",
        ],
        references: [
            "Adams, W. S., A magic hexagon, 1957 (order 3 discovered by Clifford W. Adams)",
            "Martin Gardner, Mathematical Games, Scientific American",
        ],
        workedExample:
            "One solution has the top row 3, 17, 18, the next row 19, 7, 1, 11, the middle row 16, 2, 5, 6, 9, the next row 12, 4, 8, 14, and the bottom row 10, 13, 15. Every row, and every diagonal in both directions, sums to 38.",
    },
};

export default mod;
