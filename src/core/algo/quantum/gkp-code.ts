/**
 * gkp-code.ts - GKP Bosonic Error Correction (Teaching Model)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Gottesman-Kitaev-Preskill code stores a qubit in a harmonic oscillator as
 * a grid state. The stabilizers displace position or momentum by 2*sqrt(pi),
 * so errors that differ by a lattice shift are indistinguishable. Error
 * correction measures each quadrature's syndrome modulo sqrt(pi), snaps to
 * the nearest lattice point, and applies the matching correction. Displacements
 * beyond half a cell snap to the wrong point and leave a logical error.
 *
 * This is a deterministic 1-mode simulation of the syndrome and snapping
 * rules. It is NOT a full continuous-variable simulation: the state itself is
 * not propagated, only the displacement bookkeeping is faithful.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(e) for e displacement errors
 *   Space: O(e) for the records plus the fixed display grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A 9 by 9 phase-space grid; lattice points are highlighted.
 *   - The measured error is CYAN, the corrected point is GREEN, a logical
 *     error is RED.
 *   - Metadata carries syndromes, snapped points, residuals, and error count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Displacement {
    q: number;
    p: number;
}

interface GkpInput {
    errors?: Displacement[];
}

const DEFAULT_ERRORS: Displacement[] = [
    { q: 0.3, p: -0.2 },
    { q: 0.7, p: 0.4 },
    { q: -0.45, p: 0.55 },
    { q: 1.2, p: 0.1 },
    { q: -0.6, p: -0.65 },
];

const DELTA = Math.sqrt(Math.PI);
const GRID = 9;
const CENTER = 4;

/** Coordinate in units of delta represented by a grid index. */
function gridCoordinate(index: number): number {
    return (index - CENTER) * (DELTA / 2);
}

/** Grid index nearest to a quadrature value. */
function gridIndex(value: number): number {
    return Math.max(0, Math.min(GRID - 1, Math.round(value / (DELTA / 2)) + CENTER));
}

/** Fold a value into the symmetric half-open cell around zero. */
function foldHalfCell(value: number): number {
    let folded = ((value % DELTA) + DELTA) % DELTA;
    if (folded > DELTA / 2) folded -= DELTA;
    return folded;
}

function makeCells(
    errorQ: number,
    errorP: number,
    snapQ: number,
    snapP: number,
    logical: boolean,
    hasError: boolean,
): VisualEntity[] {
    const errorCol = gridIndex(errorQ);
    const errorRow = gridIndex(errorP);
    const snapCol = gridIndex(snapQ);
    const snapRow = gridIndex(snapP);
    const cells: VisualEntity[] = [];
    for (let row = 0; row < GRID; row += 1) {
        for (let col = 0; col < GRID; col += 1) {
            const onLattice = col % 4 === 0 && row % 4 === 0;
            const isError = hasError && col === errorCol && row === errorRow;
            const isSnap = hasError && col === snapCol && row === snapRow;
            let state: EntityState = onLattice ? "highlight" : "idle";
            let label = onLattice ? "L" : "";
            if (isSnap) {
                state = logical ? "error" : "sorted";
                label = "c";
            }
            if (isError) {
                state = logical ? "error" : "active";
                label = "e";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label,
                value: onLattice ? 1 : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    q: Number((gridCoordinate(col) / DELTA).toFixed(2)),
                    p: Number((gridCoordinate(row) / DELTA).toFixed(2)),
                    lattice: onLattice,
                },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GkpInput | null) ?? {};
    const errors: Displacement[] =
        Array.isArray(task.errors) && task.errors.length > 0
            ? task.errors.map((e) => ({ q: Number(e?.q ?? 0), p: Number(e?.p ?? 0) }))
            : DEFAULT_ERRORS.map((e) => ({ ...e }));
    const logicalFlags: boolean[] = [];
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        record: Record<string, number | string | boolean>,
    ): VisualFrame => {
        const q = Number(record["qErr"] ?? 0) * DELTA;
        const p = Number(record["pErr"] ?? 0) * DELTA;
        const sq = Number(record["qSnap"] ?? 0) * DELTA;
        const sp = Number(record["pSnap"] ?? 0) * DELTA;
        const hasError = record["current"] !== undefined && Number(record["current"]) >= 0;
        const logical = record["logical"] === true;
        return {
            stepNumber: step++,
            entities: makeCells(q, p, sq, sp, logical, hasError),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                delta: Number(DELTA.toFixed(6)),
                latticeSpacing: Number((2 * DELTA).toFixed(6)),
                errors: errors.length,
                logicalCount: logicalFlags.filter(Boolean).length,
                logicalFlags: logicalFlags.map((flag) => (flag ? 1 : 0)),
                ...record,
            },
        };
    };

    yield emit("Start with the lattice spacing 2*sqrt(pi) and the displacement list.", 0, {
        current: -1,
        logical: false,
    });

    for (let i = 0; i < errors.length; i += 1) {
        const error = errors[i] as Displacement;
        const q = error.q * DELTA;
        const p = error.p * DELTA;
        yield emit(
            `Error ${i}: displacement q = ${error.q.toFixed(2)} delta and p = ${error.p.toFixed(2)} delta.`,
            1,
            {
                current: i,
                qErr: error.q,
                pErr: error.p,
                logical: false,
            },
        );

        const syndromeQ = foldHalfCell(q);
        const syndromeP = foldHalfCell(p);
        yield emit(
            `Syndrome ${i}: q mod delta = ${(syndromeQ / DELTA).toFixed(2)} delta, p mod delta = ${(syndromeP / DELTA).toFixed(2)} delta.`,
            2,
            {
                current: i,
                qErr: error.q,
                pErr: error.p,
                qSyndrome: Number((syndromeQ / DELTA).toFixed(3)),
                pSyndrome: Number((syndromeP / DELTA).toFixed(3)),
                logical: false,
            },
        );

        const snapQ = Math.round(q / (2 * DELTA)) * 2 * DELTA;
        const snapP = Math.round(p / (2 * DELTA)) * 2 * DELTA;
        yield emit(
            `Snap to the nearest lattice point: q = ${(snapQ / DELTA).toFixed(2)} delta, p = ${(snapP / DELTA).toFixed(2)} delta.`,
            3,
            {
                current: i,
                qErr: error.q,
                pErr: error.p,
                qSnap: Number((snapQ / DELTA).toFixed(3)),
                pSnap: Number((snapP / DELTA).toFixed(3)),
                logical: false,
            },
        );

        yield emit(
            `Correction ${i}: displace q by ${((snapQ - q) / DELTA).toFixed(2)} delta and p by ${((snapP - p) / DELTA).toFixed(2)} delta.`,
            4,
            {
                current: i,
                qErr: error.q,
                pErr: error.p,
                qSnap: Number((snapQ / DELTA).toFixed(3)),
                pSnap: Number((snapP / DELTA).toFixed(3)),
                qCorrection: Number(((snapQ - q) / DELTA).toFixed(3)),
                pCorrection: Number(((snapP - p) / DELTA).toFixed(3)),
                logical: false,
            },
        );

        const residualQ = q - snapQ;
        const residualP = p - snapP;
        yield emit(
            `Residual ${i}: ${(residualQ / DELTA).toFixed(2)} delta in q and ${(residualP / DELTA).toFixed(2)} delta in p.`,
            5,
            {
                current: i,
                qErr: error.q,
                pErr: error.p,
                qSnap: Number((snapQ / DELTA).toFixed(3)),
                pSnap: Number((snapP / DELTA).toFixed(3)),
                residualQ: Number((residualQ / DELTA).toFixed(3)),
                residualP: Number((residualP / DELTA).toFixed(3)),
                logical: false,
            },
        );

        const logical = Math.abs(residualQ) > DELTA / 2 || Math.abs(residualP) > DELTA / 2;
        logicalFlags.push(logical);
        yield emit(
            logical
                ? `Logical error ${i}: a residual beyond half a cell means the wrong lattice point was chosen.`
                : `Error ${i} corrected: both residuals stay within half a cell.`,
            6,
            {
                current: i,
                qErr: error.q,
                pErr: error.p,
                qSnap: Number((snapQ / DELTA).toFixed(3)),
                pSnap: Number((snapP / DELTA).toFixed(3)),
                residualQ: Number((residualQ / DELTA).toFixed(3)),
                residualP: Number((residualP / DELTA).toFixed(3)),
                logical,
            },
        );
    }

    const logicalCount = logicalFlags.filter(Boolean).length;
    yield emit(`Done: ${errors.length} error(s) processed, ${logicalCount} logical error(s).`, 7, {
        current: -1,
        logical: logicalCount > 0,
        logicalCount,
    });
}

const module: AlgorithmModule = {
    id: "gkp-code",
    name: "GKP Bosonic Error Correction (Teaching Model)",
    category: "quantum",
    complexity: { time: "O(e)", space: "O(e)" },
    defaultInput: { errors: DEFAULT_ERRORS },
    visualType: "grid",
    run,
    education: {
        intuition:
            "A GKP grid state looks like a comb of position spikes repeated every 2*sqrt(pi), and the same in momentum. Small shifts slide the comb but barely change how it overlaps with the ideal lattice, so measuring the shift modulo one cell reveals the error without destroying the encoded qubit. If the shift is less than half a cell, snapping back to the nearest lattice point repairs it. A larger shift is indistinguishable from a smaller one plus a lattice jump, and that jump is a logical error.",
        invariants: [
            "The syndrome is the displacement modulo sqrt(pi), so it lies within half a cell of zero.",
            "The residual after correction is a multiple of sqrt(pi).",
            "A residual beyond half a cell exactly signals an odd lattice jump.",
        ],
        correctness:
            "Stabilizers displace by 2*sqrt(pi), so the measurement outcome is periodic with period sqrt(pi) and the decoder can only learn the error modulo that period. Snapping to the nearest multiple of 2*sqrt(pi) minimizes the residual. When every residual is at most half a cell the correction returns the state to the code space with no logical action. When a residual exceeds half a cell the nearest point differs from the true point by an odd multiple of sqrt(pi), which is exactly a logical Pauli displacement, so the error is unrecoverable.",
        complexityRationale:
            "Each displacement needs constant arithmetic per quadrature, so e errors cost O(e) time. The records keep a constant amount of state per error, and the display grid is fixed size.",
        uses: [
            "Hardware-efficient bosonic qubits in superconducting cavities",
            "Teaching continuous-variable stabilizer codes",
            "Modeling analog error correction thresholds",
        ],
        references: [
            "Gottesman, Kitaev, and Preskill, Encoding a Qubit in an Oscillator, 2001",
            "Terhal, Conrad, and Vuillot, Towards Passive Qubit Protection with the GKP Code, 2020",
        ],
        workedExample:
            "A displacement of 0.3 delta is within half a cell, so it snaps to zero and is corrected. A displacement of 1.2 delta snaps to 2 delta, leaving a residual of -0.8 delta, which exceeds half a cell and is flagged as a logical error.",
    },
    pseudocode: [
        "start with the lattice spacing and the list of displacement errors",
        "for each displacement error separate the two quadratures",
        "measure each quadrature's syndrome modulo half a lattice cell",
        "snap each quadrature to the nearest lattice point",
        "apply the correction implied by that lattice point",
        "compute the residual displacement left after correction",
        "flag a logical error when the residual exceeds half a cell",
        "done: report corrections, residuals, and logical errors",
    ],
};

export default module;
