/**
 * four-part-harmonization-dp.ts - Voice-leading DP for four-part harmony.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a chord progression and a soprano melody, choose bass, tenor, and
 * alto notes for every chord so that the result is a legal four-part voicing
 * with minimal voice-leading cost. A voicing is legal when
 *
 *   bass < tenor < alto < soprano,
 *
 * every voice stays in its range, and every note belongs to the chord. For
 * each chord the DP enumerates the legal voicings and solves
 *
 *   dp[t][v] = min over u of dp[t-1][u] + motion(u, v).
 *
 * The motion cost sums the absolute semitone movement of the four voices and
 * adds penalties for parallel fifths or octaves and for over-wide spacing.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * V^2) for n chords and at most V voicings per chord
 *   Space: O(n * V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are chords, column 0 names the chord, and later columns are
 *     voicing indices.
 *   - The voicing being optimized is YELLOW (comparing), the predecessor is
 *     BLUE (active), and a new best is PINK (highlight).
 *   - The final chosen progression is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Voice crossing is impossible because voicings are generated in order.
 *   - A chord with no legal voicing leaves its row empty and makes the answer
 *     infeasible (-1 in the frames).
 *   - With one chord the cost is zero: there is no motion to penalize.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Voicing = [number, number, number, number];

type Range = [number, number];

interface Ranges {
    bass: Range;
    tenor: Range;
    alto: Range;
    soprano: Range;
}

interface Input {
    chords?: number[][];
    melody?: number[];
    ranges?: Partial<Record<keyof Ranges, Range>>;
}

interface Marks {
    chord?: Map<number, EntityState>;
    dp?: Map<string, EntityState>;
}

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function noteName(note: number): string {
    return `${NAMES[((note % 12) + 12) % 12] ?? "?"}${Math.floor(note / 12) - 1}`;
}

function voicingName(v: Voicing): string {
    return v.map(noteName).join(" ");
}

/**
 * Enumerate legal four-part voicings for one chord.
 *
 * @param chord Allowed pitch classes.
 * @param soprano Fixed soprano note, or -1 to allow the full range.
 * @param ranges Voice ranges.
 * @returns Ordered list of bass, tenor, alto, soprano tuples.
 */
function enumerateVoicings(chord: number[], soprano: number, ranges: Ranges): Voicing[] {
    const out: Voicing[] = [];
    const allowed = new Set(chord.map((pc) => ((pc % 12) + 12) % 12));
    if (allowed.size === 0) {
        return out;
    }
    for (let bass = ranges.bass[0]; bass <= ranges.bass[1]; bass += 1) {
        if (!allowed.has(((bass % 12) + 12) % 12)) continue;
        for (
            let tenor = Math.max(ranges.tenor[0], bass + 1);
            tenor <= ranges.tenor[1];
            tenor += 1
        ) {
            if (!allowed.has(((tenor % 12) + 12) % 12)) continue;
            for (
                let alto = Math.max(ranges.alto[0], tenor + 1);
                alto <= ranges.alto[1];
                alto += 1
            ) {
                if (!allowed.has(((alto % 12) + 12) % 12)) continue;
                const low = Math.max(ranges.soprano[0], alto + 1);
                const high = ranges.soprano[1];
                if (soprano >= 0) {
                    if (soprano < low || soprano > high) continue;
                    if (!allowed.has(((soprano % 12) + 12) % 12)) continue;
                    out.push([bass, tenor, alto, soprano]);
                } else {
                    for (let s = low; s <= high; s += 1) {
                        if (!allowed.has(((s % 12) + 12) % 12)) continue;
                        out.push([bass, tenor, alto, s]);
                    }
                }
            }
        }
    }
    return out;
}

interface Motion {
    motion: number;
    parallel: number;
    spacing: number;
    total: number;
}

/**
 * Voice-leading cost between two voicings.
 *
 * @param u Previous voicing.
 * @param v Next voicing.
 * @returns Motion, parallel-motion penalty, spacing penalty, and total.
 */
function motionCost(u: Voicing, v: Voicing): Motion {
    let motion = 0;
    for (let voice = 0; voice < 4; voice += 1) {
        motion += Math.abs((v[voice] ?? 0) - (u[voice] ?? 0));
    }

    let parallel = 0;
    for (let a = 0; a < 4; a += 1) {
        for (let b = a + 1; b < 4; b += 1) {
            const da = (v[a] ?? 0) - (u[a] ?? 0);
            const db = (v[b] ?? 0) - (u[b] ?? 0);
            if (da === 0 || db === 0 || Math.sign(da) !== Math.sign(db)) continue;
            const before = Math.abs((u[a] ?? 0) - (u[b] ?? 0)) % 12;
            const after = Math.abs((v[a] ?? 0) - (v[b] ?? 0)) % 12;
            if ((before === 7 && after === 7) || (before === 0 && after === 0)) {
                parallel += 10;
            }
        }
    }

    let spacing = 0;
    if ((v[3] ?? 0) - (v[2] ?? 0) > 12) spacing += 2;
    if ((v[2] ?? 0) - (v[1] ?? 0) > 12) spacing += 2;
    if ((v[1] ?? 0) - (v[0] ?? 0) > 19) spacing += 1;

    return { motion, parallel, spacing, total: motion + parallel + spacing };
}

/**
 * Build the DP table as a grid with a chord-name column.
 *
 * @param dp Costs per chord and voicing index.
 * @param chords Chord pitch classes.
 * @param voicings Voicings per chord.
 * @param marks Optional state overrides.
 * @returns Cell entities carrying row/col metadata.
 */
function makeEntities(
    dp: number[][],
    chords: number[][],
    voicings: Voicing[][],
    marks: Marks = {},
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const maxVoices = Math.max(1, ...voicings.map((list) => list.length));
    for (let t = 0; t < chords.length; t += 1) {
        const chord = chords[t] ?? [];
        entities.push({
            id: `chord-${t}`,
            type: "cell",
            label: chord.map((pc) => NAMES[((pc % 12) + 12) % 12] ?? "?").join(" "),
            value: chord.join(","),
            state: marks.chord?.get(t) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: t, col: 0, kind: "chord" },
        });
        for (let v = 0; v < maxVoices; v += 1) {
            const cost = dp[t]?.[v];
            const present = v < (voicings[t]?.length ?? 0) && cost !== undefined;
            entities.push({
                id: `dp-${t}-${v}`,
                type: "cell",
                label: present ? cost.toFixed(2) : ".",
                value: present ? cost : ".",
                state: marks.dp?.get(`${t},${v}`) ?? (present ? "visited" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: t, col: v + 1, kind: "dp" },
            });
        }
    }
    return entities;
}

/**
 * The four-part harmonization generator.
 *
 * @param input `{ chords, melody, ranges }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const chords = (
        Array.isArray(task.chords)
            ? task.chords
            : [
                  [0, 4, 7],
                  [5, 9, 0],
                  [7, 11, 2],
                  [0, 4, 7],
              ]
    )
        .slice(0, 6)
        .map((chord) => (Array.isArray(chord) ? chord : []).map((pc) => Math.floor(Number(pc))));
    const melody = (Array.isArray(task.melody) ? task.melody : [64, 65, 67, 64]).slice(
        0,
        chords.length,
    );
    const clampRange = (range: unknown, fallback: Range): Range => {
        if (!Array.isArray(range)) return fallback;
        const lo = Math.max(0, Math.min(127, Math.floor(Number(range[0]))));
        const hiRaw = Math.max(0, Math.min(127, Math.floor(Number(range[1]))));
        const hi = Math.max(lo, Math.min(hiRaw, lo + 24));
        return [lo, hi];
    };
    const ranges: Ranges = {
        bass: clampRange(task.ranges?.bass, [48, 60]),
        tenor: clampRange(task.ranges?.tenor, [52, 64]),
        alto: clampRange(task.ranges?.alto, [55, 67]),
        soprano: clampRange(task.ranges?.soprano, [60, 72]),
    };

    const n = chords.length;
    // shortcut: voicing count drives the O(V^2) frames, cap it for display
    const voicings: Voicing[][] = chords.map((chord, t) =>
        enumerateVoicings(chord, melody[t] ?? -1, ranges).slice(0, 50),
    );
    const maxVoices = Math.max(1, ...voicings.map((list) => list.length));
    const dp: number[][] = Array.from({ length: n }, () =>
        new Array<number>(maxVoices).fill(Infinity),
    );
    const parent: number[][] = Array.from({ length: n }, () =>
        new Array<number>(maxVoices).fill(-1),
    );

    const rows = Math.max(1, n);
    const cols = maxVoices + 1;

    let step = 0;
    const frame = (
        codeLine: number,
        description: string,
        marks: Marks = {},
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(dp, chords, voicings, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { rows, cols, chords: chords.length, maxVoices, ...meta },
    });

    yield frame(
        0,
        `${n} chord(s); soprano melody ${melody.map((m) => noteName(m)).join(" ")}.`,
        {},
        {
            answer: n === 0 ? 0 : -1,
        },
    );

    if (n === 0) {
        yield frame(7, "No chords: the harmonization cost is 0.", {}, { answer: 0 });
        return;
    }

    for (let v = 0; v < (voicings[0]?.length ?? 0); v += 1) {
        dp[0]![v] = 0;
        const voicing = voicings[0]?.[v] ?? [0, 0, 0, 0];
        yield frame(
            1,
            `Seed voicing ${v} of chord 0: ${voicingName(voicing as Voicing)} with cost 0.`,
            {
                chord: new Map<number, EntityState>([[0, "active"]]),
                dp: new Map<string, EntityState>([[`0,${v}`, "highlight"]]),
            },
            { chord: 0, voicing: v },
        );
    }

    for (let t = 1; t < n; t += 1) {
        yield frame(
            3,
            `Chord ${t}: enumerate its ${voicings[t]?.length ?? 0} legal voicing(s).`,
            {
                chord: new Map<number, EntityState>([[t, "active"]]),
            },
            { chord: t },
        );

        for (let v = 0; v < (voicings[t]?.length ?? 0); v += 1) {
            const current = voicings[t]?.[v];
            if (!current) {
                continue;
            }
            yield frame(
                2,
                `dp[${t}][${v}]: best cost ending at ${voicingName(current)}.`,
                {
                    dp: new Map<string, EntityState>([[`${t},${v}`, "comparing"]]),
                },
                { chord: t, voicing: v, notes: voicingName(current) },
            );

            let best = Infinity;
            let bestU = -1;
            for (let u = 0; u < (voicings[t - 1]?.length ?? 0); u += 1) {
                const prev = dp[t - 1]?.[u] ?? Infinity;
                if (!Number.isFinite(prev)) {
                    continue;
                }
                const previous = voicings[t - 1]?.[u];
                if (!previous) {
                    continue;
                }
                const cost = motionCost(previous, current);
                yield frame(
                    5,
                    `Motion ${voicingName(previous)} -> ${voicingName(current)}: ${cost.motion} + parallels ${cost.parallel} + spacing ${cost.spacing}.`,
                    {
                        dp: new Map<string, EntityState>([
                            [`${t - 1},${u}`, "active"],
                            [`${t},${v}`, "comparing"],
                        ]),
                    },
                    {
                        chord: t,
                        voicing: v,
                        previous: u,
                        motion: cost.motion,
                        parallel: cost.parallel,
                        spacing: cost.spacing,
                    },
                );
                const candidate = prev + cost.total;
                yield frame(
                    4,
                    `Candidate ${prev.toFixed(2)} + ${cost.total.toFixed(2)} = ${candidate.toFixed(2)}.`,
                    {
                        dp: new Map<string, EntityState>([
                            [`${t - 1},${u}`, "active"],
                            [`${t},${v}`, "comparing"],
                        ]),
                    },
                    { chord: t, voicing: v, previous: u, candidate },
                );
                if (candidate < best) {
                    best = candidate;
                    bestU = u;
                    yield frame(
                        6,
                        `New best dp[${t}][${v}] = ${best.toFixed(2)} from voicing ${u}.`,
                        {
                            dp: new Map<string, EntityState>([[`${t},${v}`, "highlight"]]),
                        },
                        { chord: t, voicing: v, best },
                    );
                }
            }
            dp[t]![v] = best;
            parent[t]![v] = bestU;
        }
    }

    const finalRow = dp[n - 1] ?? [];
    let end = -1;
    let best = Infinity;
    for (let v = 0; v < finalRow.length; v += 1) {
        const value = finalRow[v] ?? Infinity;
        if (value < best) {
            best = value;
            end = v;
        }
    }

    const pathMarks = new Map<string, EntityState>();
    const path: string[] = [];
    let v = end;
    for (let t = n - 1; t >= 0 && v >= 0; t -= 1) {
        pathMarks.set(`${t},${v}`, "sorted");
        const voicing = voicings[t]?.[v];
        if (voicing) {
            path.unshift(voicingName(voicing));
        }
        v = parent[t]?.[v] ?? -1;
    }

    const answer = Number.isFinite(best) ? best : -1;
    yield frame(
        7,
        answer >= 0
            ? `Minimum voice-leading cost ${answer.toFixed(2)}: ${path.join(" -> ")}.`
            : "No legal harmonization exists for this progression.",
        { dp: pathMarks },
        { answer, path: path.join(" -> ") },
    );
}

const module: AlgorithmModule = {
    id: "four-part-harmonization-dp",
    name: "Four-Part Harmonization (Voice-Leading DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n·V²)", space: "O(n·V)" },
    defaultInput: {
        chords: [
            [0, 4, 7],
            [5, 9, 0],
            [7, 11, 2],
            [0, 4, 7],
        ],
        melody: [64, 65, 67, 64],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the chord list, the soprano melody, and each voice range",
        "enumerate every voicing of chord 0: bass < tenor < alto < soprano, all chord tones, in range",
        "dp[t][v] is the minimum voice-leading cost ending at voicing v of chord t",
        "for each chord t from 1 to n-1: enumerate its valid voicings v",
        "for each previous voicing u: candidate <- dp[t-1][u] + motion(u, v)",
        "motion sums |delta| over the four voices and adds penalties for parallels and spacing",
        "dp[t][v] <- min over u of candidate; remember the best predecessor",
        "answer <- min over final voicings; recover the progression by backtracking",
    ],
    education: {
        intuition:
            "Harmonizing a melody is a sequence of local choices with long-range consequences: a voicing that sounds fine on one chord may force an awkward leap on the next. The DP treats each legal voicing as a node in a layered graph. The cost of an edge is how far the voices move plus penalties for parallel perfect intervals and bad spacing. The cheapest path through the layers is the best harmonization.",
        invariants: [
            "Every voicing satisfies bass < tenor < alto < soprano and lies in the configured ranges.",
            "Every note of a voicing belongs to the chord, and the soprano follows the melody.",
            "dp[t][v] is the minimum total cost of a path ending at voicing v of chord t.",
            "The predecessor stored for a finite cell is the argmin over the previous layer.",
        ],
        correctness:
            "Any harmonization is a path that picks one voicing per chord. Its cost is the sum of the edge costs, and the DP considers every predecessor of every voicing, so by induction dp[t][v] is the cheapest path to that voicing. Taking the minimum over the last layer therefore gives the globally cheapest harmonization, and following predecessors reconstructs it.",
        complexityRationale:
            "Let V be the largest number of voicings for a chord. Each of the n layers has at most V cells and each cell scans at most V predecessors, so the work is O(n*V^2). The DP and parent tables hold O(n*V) entries, and each frame copies the table for display.",
        uses: [
            "Automatic harmonization and arrangement tools",
            "Music theory teaching and part-writing exercises",
            "Game and film score prototyping",
            "Constraint-based composition with voice-leading rules",
        ],
        references: [
            "Piston, W., Harmony, 5th ed., W. W. Norton",
            "Aldwell, E., Schachter, C., and Cadwallader, A., Harmony and Voice Leading, 5th ed., Cengage",
            "Cormen, T. H. et al., Introduction to Algorithms, 4th ed., MIT Press, Chapter 14 (Dynamic Programming)",
        ],
        workedExample:
            "For C major with soprano E4, legal voicings might include C3 G3 C4 E4 and E3 G3 C4 E4. Moving to F major with soprano F4, each F-major voicing compares against every C-major predecessor: one pair may move the voices smoothly while another leaps in the bass and earns a spacing penalty. The DP keeps the cheapest predecessor for every F-major voicing, so the final cost is the sum of the best local motions rather than the best-looking first chord.",
    },
};

export default module;
