/**
 * cyclic-reduction.ts - Cyclic Reduction for Tridiagonal Systems
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cyclic reduction solves a tridiagonal linear system by eliminating every
 * odd-indexed unknown in one sweep. Each odd row expresses its unknown in
 * terms of its two even neighbors; substituting that expression into the
 * neighbors leaves a smaller tridiagonal system on the even rows. Repeating
 * halves the size each level, so the work is logarithmic in depth and the
 * levels can run in parallel. A direct solve of the last one-by-one system
 * followed by back-substitution recovers every eliminated unknown.
 *
 * The demo solves the one-dimensional Poisson problem with Dirichlet
 * boundary conditions, whose matrix has sub-diagonal, diagonal, and
 * super-diagonal entries -1, 2, -1 and right-hand side 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) work total, O(log n) levels deep
 *   Space: O(n) for the saved rows and back-substitution values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each original row is a grid row of four cells: a, b, c, d.
 *   - Rows eliminated at a level fade to grey; even rows being updated glow.
 *   - Solved rows return in green during back-substitution.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Row {
    a: number;
    b: number;
    c: number;
    d: number;
}

interface SavedRow {
    row: Row;
    pos: number;
    orig: number;
}

interface Level {
    activeOrigs: number[];
    eliminated: SavedRow[];
}

const COLS: Array<"a" | "b" | "c" | "d"> = ["a", "b", "c", "d"];

function clampInt(value: unknown, lo: number, hi: number, fallback: number): number {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
}

/** Build the n by 4 cell grid; a missing row shows as a dash. */
function makeCells(
    cur: Map<number, Row>,
    count: number,
    states: Map<number, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let r = 0; r < count; r += 1) {
        const row = cur.get(r);
        for (let k = 0; k < COLS.length; k += 1) {
            const key = COLS[k]!;
            const value = row ? row[key] : null;
            cells.push({
                id: `cell-${r}-${k}`,
                type: "cell" as const,
                label: value === null ? "-" : value.toFixed(3),
                value: value === null ? "-" : value,
                state: states.get(r) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: k, name: key },
            });
        }
    }
    return cells;
}

/** Cyclic reduction on a tridiagonal system. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n = clampInt(task.n ?? 7, 3, 15, 7);

    const initial: Row[] = Array.from({ length: n }, (_, i) => ({
        a: i > 0 ? -1 : 0,
        b: 2,
        c: i < n - 1 ? -1 : 0,
        d: 1,
    }));

    const cur = new Map<number, Row>();
    const states = new Map<number, EntityState>();
    for (let i = 0; i < n; i += 1) {
        cur.set(i, { ...initial[i]! });
        states.set(i, "idle");
    }

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[] | string[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(cur, n, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { n, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(`Tridiagonal Poisson system of ${n} rows: a·x[i-1] + b·x[i] + c·x[i+1] = d[i].`, 0, {
        level: 0,
        active: Array.from({ length: n }, (_, i) => i),
    });

    const levels: Level[] = [];
    let active: Array<{ row: Row; orig: number }> = initial.map((row, orig) => ({
        row: { ...row },
        orig,
    }));
    let level = 0;

    while (active.length > 1) {
        const activeOrigs = active.map((e) => e.orig);
        yield emit(
            `Level ${level}: ${active.length} active unknown(s) remain, rows ${activeOrigs.join(", ")}.`,
            1,
            { level, active: activeOrigs },
        );

        const eliminated: SavedRow[] = [];
        active.forEach((e, pos) => {
            if (pos % 2 === 1) {
                states.set(e.orig, "comparing");
                eliminated.push({ row: { ...e.row }, pos, orig: e.orig });
            }
        });
        yield emit(
            eliminated.length > 0
                ? `Eliminate x[${eliminated.map((e) => e.orig).join("], x[")}] using their own rows.`
                : "No odd row to eliminate at this level.",
            2,
            { level, eliminate: eliminated.map((e) => e.orig) },
        );

        for (const e of eliminated) {
            const E = e.row;
            const left = active[e.pos - 1];
            const right = active[e.pos + 1];
            if (left) {
                const oldC = left.row.c;
                left.row.b -= (oldC * E.a) / E.b;
                left.row.c = (-oldC * E.c) / E.b;
                left.row.d -= (oldC * E.d) / E.b;
            }
            if (right) {
                const oldA = right.row.a;
                right.row.a = (-oldA * E.a) / E.b;
                right.row.b -= (oldA * E.c) / E.b;
                right.row.d -= (oldA * E.d) / E.b;
            }
        }

        for (const e of eliminated) {
            cur.delete(e.orig);
            states.set(e.orig, "unvisited");
        }
        for (const e of active) {
            if (cur.has(e.orig)) {
                cur.set(e.orig, { ...e.row });
                states.set(e.orig, "active");
            }
        }
        yield emit(`Even neighbors absorb the eliminated rows; their b and d entries changed.`, 3, {
            level,
            active: active.filter((_, pos) => pos % 2 === 0).map((e) => e.orig),
        });

        levels.push({ activeOrigs, eliminated });
        active = active.filter((_, pos) => pos % 2 === 0);
        for (const e of active) states.set(e.orig, "idle");
        yield emit(`Keep the ${active.length} even row(s) as the smaller tridiagonal system.`, 4, {
            level,
            active: active.map((e) => e.orig),
        });
        level += 1;
    }

    const x = new Map<number, number>();
    const last = active[0]!;
    x.set(last.orig, last.row.d / last.row.b);
    states.set(last.orig, "sorted");
    yield emit(
        `The last 1x1 system gives x[${last.orig}] = ${x.get(last.orig)!.toFixed(6)} directly.`,
        5,
        { level, solved: last.orig, value: x.get(last.orig)! },
    );

    for (let l = levels.length - 1; l >= 0; l -= 1) {
        const lv = levels[l]!;
        for (const e of lv.eliminated) {
            const leftOrig = lv.activeOrigs[e.pos - 1];
            const rightOrig = lv.activeOrigs[e.pos + 1];
            const xl = leftOrig !== undefined ? (x.get(leftOrig) ?? 0) : 0;
            const xr = rightOrig !== undefined ? (x.get(rightOrig) ?? 0) : 0;
            const value = (e.row.d - e.row.a * xl - e.row.c * xr) / e.row.b;
            x.set(e.orig, value);
            states.set(e.orig, "sorted");
            cur.set(e.orig, { ...e.row });
        }
        yield emit(
            `Back-substitute level ${l}: recover ${lv.eliminated.map((e) => `x[${e.orig}]`).join(", ")} from their saved rows.`,
            6,
            { level: l, recovered: lv.eliminated.map((e) => e.orig) },
        );
    }

    const solution = Array.from({ length: n }, (_, i) => x.get(i) ?? 0);
    let residual = 0;
    for (let i = 0; i < n; i += 1) {
        const r = initial[i]!;
        const sum =
            r.a * (i > 0 ? solution[i - 1]! : 0) +
            r.b * solution[i]! +
            r.c * (i < n - 1 ? solution[i + 1]! : 0);
        residual = Math.max(residual, Math.abs(sum - r.d));
    }
    yield emit(
        `Solution [${solution.map((v) => v.toFixed(4)).join(", ")}]; largest residual ${residual.toExponential(2)}.`,
        7,
        { level: 0, solution, residual },
    );
}

const module: AlgorithmModule = {
    id: "cyclic-reduction",
    name: "Cyclic Reduction",
    category: "numerical-optimization",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { n: 7 },
    visualType: "grid",
    run,
    education: {
        intuition:
            "A tridiagonal system couples each unknown only to its immediate neighbors. Pick one unknown in an odd position and use its own equation to express it through its two even neighbors, then fold that expression into those neighbors. Every odd unknown disappears and the even ones form a new, smaller tridiagonal system of the same shape. Repeat until one unknown is left, solve it, and unwind the eliminations in reverse.",
        invariants: [
            "Every reduced system is equivalent to the original: it has the same solution.",
            "After each level the active unknowns are a subset of the previous level's, spaced twice as far apart.",
            "A saved odd row plus its two solved neighbors determines its unknown exactly.",
        ],
        correctness:
            "Each elimination is a single Gaussian-elimination step: it substitutes one row's unknown into its neighbors, which preserves the solution set. Halving the index set until one row remains terminates because the size strictly decreases. The final unknown is solved directly, and back-substitution evaluates each saved row with already-known neighbors, so the recovered vector satisfies every original equation.",
        complexityRationale:
            "Level k has about n/2^k active rows and each is touched a constant number of times, so the total work is a geometric series bounded by O(n). The depth is O(log n), which is what makes the method attractive on parallel hardware. Saving eliminated rows costs O(n) space.",
        uses: [
            "Fast Poisson solvers on parallel computers",
            "Preconditioning for iterative solvers",
            "Circuit simulation and spline interpolation with banded matrices",
        ],
        references: [
            "Hockney, A fast direct solution of Poisson's equation using Fourier analysis, 1965",
            "Golub and Van Loan, Matrix Computations, chapter on banded systems",
        ],
        workedExample:
            "For n = 3 with rows (-, 2, -1), (-1, 2, -1), (-1, 2, -), eliminating the middle row updates the two outer rows to a 2x2 system; eliminating the first updates the last to a 1x1 system. Solving it and substituting back gives the known Poisson solution.",
    },
    pseudocode: [
        "build the tridiagonal system a·x[i-1] + b·x[i] + c·x[i+1] = d[i]",
        "while more than one unknown remains in the active system",
        "for each odd active index i: eliminate x[i] using row i",
        "update the even neighbors i-1 and i+1 with the eliminated row",
        "keep the even-indexed rows as the smaller system",
        "solve the final one-unknown system directly",
        "back-substitute each eliminated unknown from its saved row",
        "done: report the solution and its residual",
    ],
};

export default module;
