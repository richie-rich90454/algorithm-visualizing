/**
 * beat-tracking-dp.ts - Dynamic-Programming Beat Tracking.
 *
 * Given an onset-strength curve and a target tempo period, choose the beat
 * sequence that best explains the onsets while staying close to the tempo:
 *
 *   score(beats) = sum onset[b] - tightness * sum (b[i] - b[i-1] - period)^2.
 *
 * The DP keeps the best score of a beat sequence ending at each frame:
 *
 *   best[t] = onset[t] + max over s < t of best[s] - tightness*(t-s-period)^2.
 *
 * Backpointers recover the chosen beats.
 *
 * Time O(n^2), space O(n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(onset: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return onset.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(2),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { onset?: number[]; period?: number; tightness?: number } | null) ?? {};
    const raw = Array.isArray(task.onset) ? task.onset : [0.2, 0.1, 0.8, 0.2, 0.1, 0.9, 0.3, 0.1, 0.7, 0.2, 0.1, 0.8];
    const onset = raw
        .filter((value) => typeof value === "number" && Number.isFinite(value))
        .slice(0, 24)
        .map((value) => Math.max(0, value));
    if (onset.length === 0) onset.push(0);
    const n = onset.length;
    const period =
        typeof task.period === "number" && Number.isFinite(task.period)
            ? Math.max(1, Math.min(Math.max(1, n), Math.floor(task.period)))
            : Math.min(4, Math.max(1, n));
    const tightness =
        typeof task.tightness === "number" && Number.isFinite(task.tightness)
            ? Math.max(0, Math.min(10, task.tightness))
            : 0.5;

    let step = 0;
    const best = onset.map((value) => value);
    const prev = onset.map(() => -1);

    const frame = (
        line: number,
        states: Map<number, EntityState>,
        description: string,
        meta: Record<string, number | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(onset, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    yield frame(
        0,
        new Map(onset.map((_, i) => [i, "idle"] as [number, EntityState])),
        "Every frame can start a beat sequence with its own onset strength.",
        { n, period, tightness },
    );

    for (let t = 1; t < n; t += 1) {
        yield frame(1, new Map([[t, "comparing"]]), `Consider ending a beat sequence at frame ${t}.`, {
            n,
            period,
            t,
        });
        for (let s = 0; s < t; s += 1) {
            yield frame(
                2,
                new Map([
                    [s, "active"],
                    [t, "comparing"],
                ]),
                `Try frame ${s} as the previous beat, a gap of ${t - s}.`,
                { n, period, t, s },
            );
            const gap = t - s;
            const candidate = (best[s] ?? 0) + (onset[t] ?? 0) - tightness * (gap - period) ** 2;
            if (candidate > (best[t] ?? 0) + 1e-12) {
                best[t] = candidate;
                prev[t] = s;
                yield frame(
                    3,
                    new Map([
                        [s, "active"],
                        [t, "sorted"],
                    ]),
                    `Improvement: best[${t}] = ${candidate.toFixed(3)} via frame ${s}.`,
                    { n, period, t, s, best: candidate },
                );
            }
        }
    }

    let end = 0;
    for (let t = 1; t < n; t += 1) if ((best[t] ?? 0) > (best[end] ?? 0)) end = t;
    const beats: number[] = [];
    for (let at = end; at !== -1; at = prev[at] ?? -1) beats.push(at);
    beats.reverse();

    yield frame(4, new Map([[end, "sorted"]]), `The best sequence ends at frame ${end} with score ${(best[end] ?? 0).toFixed(3)}.`, {
        n,
        period,
        end,
        bestScore: best[end] ?? 0,
    });
    yield frame(
        5,
        new Map(beats.map((b) => [b, "sorted"] as [number, EntityState])),
        `Recovered beats [${beats.join(", ")}] by following the backpointers.`,
        { n, period, tightness, bestScore: best[end] ?? 0, beats },
    );
}

const module: AlgorithmModule = {
    id: "beat-tracking-dp",
    name: "Beat Tracking (Dynamic Programming)",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { period: 4, tightness: 0.5 },
    visualType: "array",
    run,
    pseudocode: [
        "set best[t] <- onset[t] and prev[t] <- none for every frame t",
        "for t from 1 to n-1",
        "  for s from 0 to t-1",
        "    candidate <- best[s] + onset[t] - tightness*(t-s-period)^2",
        "    if candidate > best[t]: best[t] <- candidate and prev[t] <- s",
        "report the beat sequence ending at the best best[t], traced through prev",
    ],
    education: {
        intuition:
            "A good beat sequence lands on strong onsets and keeps successive beats about one tempo period apart. The score trades these two goals off: every chosen beat earns its onset strength, and every gap pays a penalty for how far it deviates from the period. Because the score of a sequence ending at t depends only on the best sequence ending at some earlier s, the problem has optimal substructure and a one-dimensional DP solves it.",
        invariants: [
            "best[t] is the maximum score of any beat sequence whose last beat is frame t.",
            "prev[t] stores the previous beat of that optimal sequence, or none if t starts it.",
            "Every candidate transition respects s < t, so the DP never revisits a frame.",
        ],
        correctness:
            "Consider an optimal sequence ending at t. Its last beat before t is some s < t, and the part up to s must itself be optimal for ending at s; otherwise replacing it would improve the whole sequence. The score decomposes into best[s] plus onset[t] minus the gap penalty, which is exactly the candidate examined for that s. Taking the maximum over all s covers every possible predecessor, and sequences with a single beat are covered by the initialization. Induction on t proves best[t] is optimal.",
        complexityRationale:
            "For each of the n frames the inner loop scans up to t predecessors, so the total work is 1 + 2 + ... + n = O(n^2). The best and prev arrays use O(n) space, and backpointers reconstruct the beats in O(n).",
        uses: [
            "Beat and tempo tracking in music information retrieval",
            "Aligning footstep or sensor events to a gait cycle",
            "Segmenting rhythmic biomedical signals such as ECG or respiration",
        ],
        references: [
            "Ellis, Beat Tracking by Dynamic Programming, Journal of New Music Research, 2007",
            "Dixon, Automatic Extraction of Tempo and Beat from Expressive Performances, 2001",
            "Muller, Fundamentals of Music Processing, beat tracking chapter",
        ],
        workedExample:
            "With onsets [0.2, 0.1, 0.8, 0.2, 0.1, 0.9] and period 3, tightness 0.5, beating at frames 2 and 5 keeps a perfect gap and scores 0.8 + 0.9 = 1.7. Inserting an extra beat at frame 4 instead pays 0.5*(1-3)^2 = 2 for the short gap, so the two-beat sequence wins.",
    },
};

export default module;
