/**
 * guitar-fingering-dp.ts - Optimal Guitar Fingering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A melody is a sequence of frets on the fretboard. For every note the player
 * must pick a finger (1-4, or 0 for an open string). Moving the hand along the
 * neck and changing fingers both cost effort, so the cheapest fingering of the
 * whole passage is not the cheapest fingering of each note in isolation. The
 * DP keeps the cheapest cost of playing the first i notes with finger f on
 * note i:
 *
 *   dp[i][f] = min over g of dp[i-1][g] + |fret[i] - fret[i-1]|
 *                                   + (f == g ? 0 : 1)
 *
 * An open string (fret 0) uses finger 0 and does not move the hand.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * F^2)
 *   Space: O(n * F)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - The winning previous finger is BLUE (active).
 *   - The chosen finger per note is GREEN (sorted).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    frets?: number[];
    strings?: number[];
}

const DEFAULT_FRETS = [3, 3, 5, 5, 4, 3];
const DEFAULT_STRINGS = [6, 5, 4, 3, 2, 1];
const FINGERS = 5;

function makeCells(dp: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < dp.length; row += 1) {
        const line = dp[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value < 0 ? "\u00b7" : String(value),
                value: value < 0 ? "impossible" : value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function normalize(input: unknown): { frets: number[]; strings: number[] } {
    const task = (input as Input | null) ?? {};
    const frets = (Array.isArray(task.frets) && task.frets.length > 0 ? task.frets : DEFAULT_FRETS)
        .slice(0, 60)
        .map((v) => Math.max(0, Math.floor(Number(v) || 0)));
    const strings =
        Array.isArray(task.strings) && task.strings.length === frets.length
            ? task.strings
            : frets.map((_f, i) => DEFAULT_STRINGS[i % DEFAULT_STRINGS.length] ?? 1);
    return { frets, strings };
}

function allowed(fret: number): number[] {
    if (fret === 0) return [0];
    return [1, 2, 3, 4];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { frets, strings } = normalize(input);
    const notes = frets.length;
    const dp: number[][] = Array.from({ length: notes }, () => new Array<number>(FINGERS).fill(-1));
    const prev: number[][] = Array.from({ length: notes }, () =>
        new Array<number>(FINGERS).fill(-1),
    );
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Guitar fingering for ${notes} notes on frets [${frets.join(", ")}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { notes, fingers: FINGERS },
    };
    step += 1;

    const firstFret = frets[0] ?? 0;
    for (const f of allowed(firstFret)) {
        dp[0][f] = firstFret + f;
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map<string, EntityState>([[`0,${f}`, "comparing"]])),
            edges: [],
            description: `Note 0 at fret ${firstFret} with finger ${f}: cost ${firstFret + f}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { notes, fingers: FINGERS, note: 0, finger: f },
        };
        step += 1;
    }

    for (let i = 1; i < notes; i += 1) {
        const fret = frets[i] ?? 0;
        const previousFret = frets[i - 1] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Note ${i} at fret ${fret} (string ${strings[i] ?? 1}): try each finger.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { notes, fingers: FINGERS, note: i },
        };
        step += 1;
        for (const f of allowed(fret)) {
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${i},${f}`, "comparing"]])),
                edges: [],
                description: `Note ${i}: consider finger ${f}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { notes, fingers: FINGERS, note: i, finger: f },
            };
            step += 1;
            let best = Number.POSITIVE_INFINITY;
            let bestG = -1;
            for (const g of allowed(previousFret)) {
                const base = dp[i - 1]?.[g] ?? -1;
                if (base < 0) continue;
                const move = Math.abs(fret - previousFret);
                const change = f === g ? 0 : 1;
                const total = base + move + change;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([
                            [`${i},${f}`, "comparing"],
                            [`${i - 1},${g}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `From finger ${g}: ${base} + move ${move} + change ${change} = ${total}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { notes, fingers: FINGERS, note: i, finger: f, from: g, total },
                };
                step += 1;
                if (total < best) {
                    best = total;
                    bestG = g;
                }
            }
            if (bestG >= 0) {
                dp[i][f] = best;
                prev[i][f] = bestG;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([
                            [`${i},${f}`, "sorted"],
                            [`${i - 1},${bestG}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `dp[${i}][${f}] = ${best} using finger ${bestG} on the previous note.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { notes, fingers: FINGERS, note: i, finger: f, from: bestG },
                };
                step += 1;
            }
        }
    }

    const last = dp[notes - 1] ?? [];
    let end = -1;
    let answer = Number.POSITIVE_INFINITY;
    for (let f = 0; f < FINGERS; f += 1) {
        const value = last[f] ?? -1;
        if (value >= 0 && value < answer) {
            answer = value;
            end = f;
        }
    }
    const path: number[] = [];
    let note = notes - 1;
    let finger = end;
    while (note >= 0 && finger >= 0) {
        path.unshift(finger);
        finger = prev[note]?.[finger] ?? -1;
        note -= 1;
    }
    const states = new Map<string, EntityState>();
    for (let i = 0; i < notes; i += 1) {
        const f = path[i];
        if (f !== undefined) states.set(`${i},${f}`, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeCells(dp, states),
        edges: [],
        description: `Cheapest fingering ${path.join("-")} costs ${answer}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { notes, fingers: FINGERS, bestCost: answer, path },
    };
}

const module: AlgorithmModule = {
    id: "guitar-fingering-dp",
    name: "Optimal Guitar Fingering",
    category: "dynamic-programming",
    complexity: { time: "O(n\u00b7F\u00b2)", space: "O(n\u00b7F)" },
    defaultInput: { frets: DEFAULT_FRETS, strings: DEFAULT_STRINGS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp with rows for each note and columns for fingers 0 through 4",
        "for the first note, dp[0][f] <- fret + f (an open string uses finger 0)",
        "for each following note i",
        "for each allowed finger f on note i",
        "dp[i][f] <- min over g of dp[i-1][g] + |fret[i] - fret[i-1]| + (f != g ? 1 : 0)",
        "remember the finger g that achieved the minimum",
        "answer <- min over f of dp[n-1][f], then backtrack the finger per note",
    ],
    education: {
        intuition:
            "Fingering is a chain of dependent choices: the best finger for a note depends on where the hand already is and which finger played the note before. Modeling each (note, finger) pair as a state turns the passage into a shortest path in a layered graph. The DP solves each layer from the fully solved previous layer, so no choice is revisited.",
        invariants: [
            "dp[i][f] is the minimum effort to play notes 0..i with finger f on note i.",
            "Every entry includes the hand movement between consecutive frets.",
            "prev[i][f] records the finger used on note i-1 by the best prefix.",
        ],
        correctness:
            "Take an optimal fingering of the first i notes ending with finger f. Removing note i leaves a fingering of the first i-1 notes ending at some finger g whose cost is at least dp[i-1][g]. Replacing that prefix with the optimal one cannot increase the total, so the recurrence considers an optimal prefix. Minimizing over g gives the true optimum, and induction on i proves the table; following prev reconstructs the fingering.",
        complexityRationale:
            "Each of n notes has at most F fingers, and each cell scans F previous fingers, so the running time is O(n*F^2). The cost and predecessor tables store n*F values, giving O(n*F) space.",
        uses: [
            "Automatic fingering suggestions in music notation software",
            "Robotic and prosthetic hand motion planning over a fretboard",
            "General chain optimization with pairwise state costs",
        ],
        references: [
            "Radicioni and Lombardo, Guitar fingering: a computational approach, 2005",
            "Saywood, The Complete Guitar Manual, DK Publishing, 2011",
        ],
        workedExample:
            "For frets [3, 3, 5, 5, 4, 3] the hand walks 3-3-5-5-4-3 and the DP keeps one finger per note. Using finger 1 throughout costs 3+1 for the first note plus the fret movement 0+2+0+1+1, for a total of 8; switching fingers only adds change penalties here, so no switch is worthwhile.",
    },
};

export default module;
