/**
 * p-square-quantile.ts – P² Quantile Estimator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * P² (Jain and Chlamtac, 1985) tracks one quantile of a stream with five
 * markers and O(1) memory. The markers sit at the probabilities
 * 0, p/2, p, (1+p)/2, and 1. After the first five observations are sorted into
 * the markers, every new value is placed in a cell, the marker positions are
 * advanced, and each interior marker is moved by a parabolic interpolation of
 * its neighbors. When the parabola leaves the bracket between its neighbors,
 * the marker takes a single linear step instead.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per observation
 *   Space: O(1), exactly five markers and five positions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the five marker heights h[i].
 *   - Row 1 holds the desired positions n'[i] for the same markers.
 *   - The cell that received the new value is YELLOW (active); the median
 *     marker is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - h[0] ≤ h[1] ≤ h[2] ≤ h[3] ≤ h[4] at every step.
 *   - n[0] ≤ n[1] ≤ n[2] ≤ n[3] ≤ n[4] at every step.
 *   - The estimate is h[2] and needs no stored stream.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A task for the P² generator. */
interface P2Task {
    stream?: number[];
    p?: number;
}

/** Round to a readable number without changing the stored value. */
function display(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/**
 * The P² quantile generator.
 *
 * @param input `{ stream, p }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as P2Task | null) ?? {};
    const stream = Array.isArray(task.stream)
        ? task.stream.slice(0, 80)
        : [12, 6, 22, 14, 3, 9, 18, 25, 7, 15, 20, 5, 11, 24, 8];
    const p = Math.max(0.05, Math.min(typeof task.p === "number" ? task.p : 0.5, 0.95));

    const q = [0, p / 2, p, (1 + p) / 2, 1];
    const h = [0, 0, 0, 0, 0];
    const n = [1, 2, 3, 4, 5];
    let step = 0;

    const initial = stream.slice(0, 5).sort((a, b) => a - b);
    const warm = Math.min(5, stream.length);
    for (let i = 0; i < 5; i += 1) {
        h[i] = initial[Math.min(i, Math.max(0, initial.length - 1))] ?? 0;
    }

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
        desired: number[] = [0, 0, 0, 0, 0],
        active: number | null = null,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i < 5; i += 1) {
            const state: EntityState = i === active ? "active" : i === 2 ? "sorted" : "unvisited";
            entities.push({
                id: `marker-${i}`,
                type: "cell",
                label: `h${i}=${display(h[i] as number)}`,
                value: h[i] as number,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: i, marker: i, position: n[i] as number, q: q[i] as number },
            });
            entities.push({
                id: `desired-${i}`,
                type: "cell",
                label: `n'${i}=${display(desired[i] as number)}`,
                value: desired[i] as number,
                state: i === active ? "comparing" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: i, marker: i, position: n[i] as number, q: q[i] as number },
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                quantile: p,
                heights: [...h],
                positions: [...n],
                desired: [...desired],
                estimate: h[2] as number,
                observed: warm,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Fill the five markers with the first ${warm} observations, sorted: [${h.join(", ")}].`,
        0,
        {},
        [0, 0, 0, 0, 0],
    );
    yield emit(
        `Desired marker probabilities for p = ${p}: [${q.map(display).join(", ")}].`,
        1,
        {},
        q.map((value, index) => (n[0] as number) + value * ((n[4] as number) - (n[0] as number))),
    );

    let observed = warm;
    for (let index = warm; index < stream.length; index += 1) {
        const x = stream[index] as number;
        observed += 1;

        let cell = 1;
        if (x < (h[0] as number)) {
            cell = 0;
        } else if (x >= (h[4] as number)) {
            cell = 4;
        } else {
            cell = 1;
            while (cell < 4 && x >= (h[cell] as number)) {
                cell += 1;
            }
        }

        h[0] = Math.min(h[0] as number, x);
        h[4] = Math.max(h[4] as number, x);
        n[cell] = (n[cell] as number) + 1;
        for (let i = cell + 1; i < 5; i += 1) {
            n[i] = (n[i] as number) + 1;
        }
        yield emit(
            `New value ${x} lands in cell ${cell}; positions n become [${n.join(", ")}].`,
            2,
            { value: x, cell },
            [0, 0, 0, 0, 0],
            cell,
        );

        const desired = q.map((value) => (n[0] as number) + value * ((n[4] as number) - (n[0] as number)));
        yield emit(
            `Desired positions n'[i] = n[0] + q[i]·(n[4] − n[0]) = [${desired.map(display).join(", ")}].`,
            3,
            { value: x, cell },
            desired,
            cell,
        );

        let method = "none";
        for (let i = 1; i <= 3; i += 1) {
            const d = (desired[i] as number) - (n[i] as number);
            const canMove =
                (d >= 1 && (n[i + 1] as number) - (n[i] as number) > 1) ||
                (d <= -1 && (n[i - 1] as number) - (n[i] as number) < -1);
            if (!canMove) {
                continue;
            }
            const sign = d >= 0 ? 1 : -1;
            const before = h[i] as number;
            const parabolic =
                before +
                (d / ((n[i + 1] as number) - (n[i - 1] as number))) *
                    (((n[i] as number) - (n[i - 1] as number) + d) *
                        (((h[i + 1] as number) - before) / ((n[i + 1] as number) - (n[i] as number))) +
                        ((n[i + 1] as number) - (n[i] as number) - d) *
                            ((before - (h[i - 1] as number)) / ((n[i] as number) - (n[i - 1] as number))));
            yield emit(
                `Marker ${i}: d = ${display(d)}; parabolic candidate h' = ${display(parabolic)}.`,
                4,
                { value: x, cell, marker: i, d, parabolic },
                desired,
                i,
            );
            if ((h[i - 1] as number) < parabolic && parabolic < (h[i + 1] as number)) {
                h[i] = parabolic;
                n[i] = desired[i] as number;
                method = "parabolic";
                yield emit(
                    `h' stays between h${i - 1} and h${i + 1} – keep the parabola, h${i} = ${display(h[i] as number)}.`,
                    5,
                    { value: x, cell, marker: i, d },
                    desired,
                    i,
                );
            } else {
                h[i] = before + (sign * ((h[i + sign] as number) - before)) / ((n[i + sign] as number) - (n[i] as number));
                n[i] = (n[i] as number) + sign;
                method = "linear";
                yield emit(
                    `h' leaves the bracket – take one linear step, h${i} = ${display(h[i] as number)}.`,
                    5,
                    { value: x, cell, marker: i, d },
                    desired,
                    i,
                );
            }
        }
        if (method === "none") {
            yield emit(
                `No marker moves after ${x}; the estimate stays ${display(h[2] as number)}.`,
                3,
                { value: x, cell, marker: -1 },
                desired,
                cell,
            );
        }
    }

    yield emit(
        `Done – the ${p}-quantile estimate is h2 = ${display(h[2] as number)}.`,
        6,
        {},
        q.map((value) => (n[0] as number) + value * ((n[4] as number) - (n[0] as number))),
        2,
    );
}

/** The P² quantile module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A quantile of a stream is easy to define and awkward to maintain without storing the stream. P² keeps just five markers: the minimum, the maximum, and three interior points around the target probability. Each new value shifts the positions, and the interior heights are nudged toward where the target probability says they should be. A parabola through the three nearby markers predicts the next height, and a linear step is used when that prediction would cross a neighbor.",
        invariants: [
            "The marker heights are nondecreasing: h[0] ≤ h[1] ≤ h[2] ≤ h[3] ≤ h[4].",
            "The marker positions are nondecreasing and increase by at most the number of observations.",
            "h[0] is the smallest value seen and h[4] is the largest.",
            "The estimate is always h[2], one of the maintained markers.",
        ],
        correctness:
            "The positions n[i] track how many observations lie below each marker, so n[4] is the total observed and n[0] counts values below the minimum marker. The desired position n'[i] = n[0] + q[i](n[4] − n[0]) is exactly where marker i should sit for its probability. Moving a marker only when the desired position differs by at least one, and only when the neighboring cell has room, preserves the ordering of both heights and positions. The parabolic step is a second-order interpolation of the marker distribution; the linear fallback keeps the step inside the neighboring bracket, so the invariants survive every update.",
        complexityRationale:
            "Each observation performs a constant number of comparisons and arithmetic operations on five markers, independent of the stream length. Memory is five heights plus five positions, O(1). The estimate is read directly from h[2].",
        uses: [
            "Streaming latency and throughput percentiles",
            "Monitoring dashboards with bounded memory",
            "Online median filters in embedded systems",
        ],
        references: [
            "R. Jain and I. Chlamtac, The P² Algorithm for Dynamic Calculation of Quantiles and Histograms Without Storing Observations, Communications of the ACM, 1985",
            "M. Greenwald and S. Khanna, Space-Efficient Online Computation of Quantile Summaries, SIGMOD 2001",
        ],
        workedExample:
            "Take p = 0.5 and the first five observations 3, 6, 12, 14, 22. The markers are [3, 6, 12, 14, 22] with positions [1, 2, 3, 4, 5]. A new value 9 falls in cell 2 because 6 ≤ 9 < 12. Positions become [1, 2, 4, 5, 6], and the desired median position is 1 + 0.5·(6 − 1) = 3.5. The marker moves toward 3.5 by the parabolic rule, keeping the median estimate between 6 and 14.",
    },
    id: "p-square-quantile",
    name: "P² Quantile Estimator",
    category: "data-structures",
    complexity: { time: "O(1) per observation", space: "O(1)" },
    defaultInput: {
        stream: [12, 6, 22, 14, 3, 9, 18, 25, 7, 15, 20, 5, 11, 24, 8],
        p: 0.5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "collect the first five values sorted into markers h[0..4]",
        "set desired probabilities q = [0, p/2, p, (1+p)/2, 1]",
        "for each new x, find its cell k and increment positions n[k..4]",
        "compute each desired position n'[i] = n[0] + q[i]·(n[4]-n[0])",
        "when n'[i] moves past n[i], try the parabolic estimate",
        "keep it if bracketed, otherwise take one linear step",
        "done: report h[2] as the quantile estimate",
    ],
};

export default module;
