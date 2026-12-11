/**
 * tree-dating.ts - Least-Squares Tree Dating
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a rooted tree and the sampling dates of its tips, date every internal
 * node under a strict molecular clock. The clock says each edge spans a
 * positive amount of time, so the squared deviation between a parent age and a
 * child age should be as small as possible. Tip ages are fixed observations.
 *
 * Minimizing the sum of squared edge differences subject to fixed tips gives
 * the harmonic property: every internal node's age equals the average of its
 * neighbors' ages. This is a discrete Laplace equation on the tree, and the
 * Dirichlet boundary (the tips) makes its solution unique. The module relaxes
 * the ages with Gauss-Seidel sweeps until the largest change falls below a
 * tolerance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sweeps · n) - each sweep visits every internal node
 *   Space: O(n) for the adjacency and the ages
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node whose age changed most is YELLOW (comparing).
 *   - Tips keep their dates and are GREEN (sorted).
 *   - Internal nodes are GRAY (unvisited) until relaxed.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Tip ages never change.
 *   - At convergence every internal age is the average of its neighbors.
 *   - The solution is the unique least-squares fit, independent of the order
 *     of relaxation.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    tipDates?: Record<string, number>;
};

const DEFAULT_PARENTS: Record<string, string | null> = {
    A: null,
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
};

const DEFAULT_DATES: Record<string, number> = { D: 0, E: 1, F: 2, G: 3 };

const TOLERANCE = 1e-10;
const MAX_SWEEPS = 5000;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENTS),
    );
    const ids = task.ids ?? Object.keys(DEFAULT_PARENTS);
    const tipDates = task.tipDates ?? DEFAULT_DATES;

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    const adjacency = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id);
        if (parent && parent !== id && ids.includes(parent)) {
            children.get(parent)?.push(id);
            adjacency.get(parent)?.push(id);
            adjacency.get(id)?.push(parent);
        }
    }
    const leaves = ids.filter((id) => (children.get(id) ?? []).length === 0);
    const internal = ids.filter((id) => (children.get(id) ?? []).length > 0);
    const meanTip =
        leaves.length > 0
            ? leaves.reduce((sum, leaf) => sum + (tipDates[leaf] ?? 0), 0) / leaves.length
            : 0;

    const ages = new Map<string, number>();
    for (const id of ids) {
        ages.set(id, leaves.includes(id) ? (tipDates[id] ?? 0) : meanTip);
    }

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        hot: string | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(parentMap, ids).map((entity) => {
            const id = entity.id.replace("node-", "");
            const state: EntityState =
                leaves.includes(id) ? "sorted" : hot === id ? "comparing" : "unvisited";
            return {
                ...entity,
                label: `${id}:${(ages.get(id) ?? 0).toFixed(3)}`,
                state,
            };
        }),
        edges: makeTreeEdges(parentMap, ids),
        description,
        codeLineNumber,
        layout: "tree",
        meta: { nodes: ids.length, internal: internal.length, ...extra },
    });

    yield snapshot(
        `Read the tree and the tip dates {${leaves.map((leaf) => `${leaf}:${tipDates[leaf] ?? 0}`).join(", ")}}.`,
        0,
        null,
        { leaves: leaves.join(",") },
    );
    step += 1;

    for (const id of internal) {
        ages.set(id, meanTip);
    }
    yield snapshot(`Initialize every internal age to the mean tip date ${meanTip.toFixed(3)}.`, 1, null, {
        meanTip,
    });
    step += 1;

    yield snapshot(
        `Tips [${leaves.join(", ")}] keep their sampling dates and are never updated.`,
        4,
        null,
    );
    step += 1;

    yield snapshot("Start the relaxation loop.", 2, null);
    step += 1;

    let sweeps = 0;
    let residual = Number.POSITIVE_INFINITY;
    for (let sweep = 0; sweep < MAX_SWEEPS; sweep += 1) {
        sweeps = sweep + 1;
        let maxChange = 0;
        let hottest: string | null = null;
        for (const id of internal) {
            const neighbors = adjacency.get(id) ?? [];
            if (neighbors.length === 0) {
                continue;
            }
            const average =
                neighbors.reduce((sum, neighbor) => sum + (ages.get(neighbor) ?? 0), 0) /
                neighbors.length;
            const change = Math.abs(average - (ages.get(id) ?? 0));
            ages.set(id, average);
            if (change > maxChange) {
                maxChange = change;
                hottest = id;
            }
        }
        residual = maxChange;
        if (sweep < 12 || maxChange < TOLERANCE) {
            yield snapshot(
                `Sweep ${sweeps}: largest change ${maxChange.toExponential(2)} at ${hottest ?? "none"}.`,
                3,
                hottest,
                { residual, sweeps },
            );
            step += 1;
            yield snapshot(`Residual after sweep ${sweeps} is ${maxChange.toExponential(2)}.`, 5, null, {
                residual,
                sweeps,
            });
            step += 1;
        }
        if (maxChange < TOLERANCE) {
            yield snapshot(`Residual is below the tolerance, so the ages have converged.`, 6, null, {
                residual,
                sweeps,
            });
            step += 1;
            break;
        }
    }

    const orderedAges = ids.map((id) => ages.get(id) ?? 0);
    yield snapshot(
        `Done: ages [${ids.map((id) => `${id}=${(ages.get(id) ?? 0).toFixed(3)}`).join(", ")}] with residual ${residual.toExponential(2)} after ${sweeps} sweep(s).`,
        7,
        null,
        { ages: orderedAges, sweeps, residual },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine rubber bands of equal stiffness on every edge, with the tips pinned to their sampling dates. The resting position minimizes total squared stretch, and at rest every free node sits at the average of its neighbors. Repeatedly replacing each free node by that average settles the whole tree.",
        invariants: [
            "Tip ages stay equal to their sampling dates.",
            "Each sweep can only decrease the total squared edge difference.",
            "At a fixed point every internal age equals the average of its neighbors.",
        ],
        correctness:
            "The objective is a strictly convex quadratic in the internal ages because it is a sum of squared differences along a connected tree with at least one fixed tip. A strictly convex function has a unique minimizer, and setting its gradient to zero gives exactly the harmonic equations: degree times age minus the neighbor ages equals the fixed-tip sum. Gauss-Seidel coordinate descent lowers the objective at every step and converges to that unique point, and the residual measures how far the current ages are from it.",
        complexityRationale:
            "One sweep touches each internal node and sums its degree, so a sweep is O(n). The number of sweeps depends on the tolerance and the tree's spectral gap, giving O(sweeps · n) time. The adjacency and the age table use O(n) space.",
        uses: [
            "Dating ancestral nodes from tip sampling times in virus outbreaks",
            "Estimating divergence times when a strict clock is assumed",
            "Teaching linear systems and relaxation on graphs",
        ],
        references: [
            "Felsenstein, Inferring Phylogenies, Sinauer Associates, 2004",
            "Sanderson, Estimating absolute rates of molecular evolution and divergence times, Molecular Biology and Evolution, 2002",
            "Saad, Iterative Methods for Sparse Linear Systems, SIAM, 2003",
        ],
        workedExample:
            "On A(B(D,E), C(F,G)) with tip dates D=0, E=1, F=2, G=3, the harmonic equations are 2A=B+C, 3B=A+1, 3C=A+5. They give A=1.5, B=0.833, C=2.167.",
    },
    id: "tree-dating",
    name: "Least-Squares Tree Dating",
    category: "tree",
    complexity: { time: "O(sweeps·n)", space: "O(n)" },
    defaultInput: { parentMap: DEFAULT_PARENTS, ids: Object.keys(DEFAULT_PARENTS), tipDates: DEFAULT_DATES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree and the sampling dates at its tips",
        "initialize every internal age to the mean tip date",
        "repeat the relaxation until the ages stop changing",
        "for each internal node, set its age to the average of its neighbors",
        "leaves keep their sampling dates and are never updated",
        "record the largest change in the sweep as the residual",
        "stop when the residual is below the tolerance",
        "done: report every node age and the residual",
    ],
};

export default module;
