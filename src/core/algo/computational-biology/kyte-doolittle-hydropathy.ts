/**
 * kyte-doolittle-hydropathy.ts – Kyte-Doolittle Hydropathy Profile
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every amino acid gets a hydropathy value: positive for residues that prefer
 * the interior of a membrane (isoleucine, valine) and negative for residues
 * that prefer water (arginine, lysine). Averaging those values in a sliding
 * window smooths the sequence into a profile where a run of positive peaks is a
 * candidate transmembrane helix. The classic window is seven residues, roughly
 * two turns of an alpha helix, and a peak above 1.6 is the usual hydrophobic
 * threshold. Grouping consecutive windows above the threshold yields segments.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n residues with a running window sum
 *   Space: O(n) for the profile and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per residue, height equal to the window average centered there.
 *   - The residues inside the current window are YELLOW (comparing).
 *   - Centers already averaged are GREEN (sorted); the rest stay GRAY.
 *   - Residues above the threshold turn PURPLE (pivot) in the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each average lies between the smallest and largest residue value.
 *   - A constant sequence produces a constant profile.
 *   - The segments are maximal runs of consecutive centers above the threshold.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Kyte-Doolittle hydropathy values, one per standard amino acid. */
const HYDROPATHY: Record<string, number> = {
    A: 1.8,
    R: -4.5,
    N: -3.5,
    D: -3.5,
    C: 2.5,
    Q: -3.5,
    E: -3.5,
    G: -0.4,
    H: -3.2,
    I: 4.5,
    L: 3.8,
    K: -3.9,
    M: 1.9,
    F: 2.8,
    P: -1.6,
    S: -0.8,
    T: -0.7,
    W: -0.9,
    Y: -1.3,
    V: 4.2,
};

const DEFAULT_SEQUENCE = "MKTIIALSYIFCLVFADYKDDDDK";
const DEFAULT_WINDOW = 7;
const THRESHOLD = 1.6;

interface Task {
    sequence: string;
    window: number;
}

function normalize(input: unknown): Task {
    const task = (input as { sequence?: unknown; window?: unknown } | null) ?? {};
    const sequence =
        typeof task.sequence === "string"
            ? task.sequence.toUpperCase().replace(/[^ACDEFGHIKLMNPQRSTVWY]/g, "")
            : DEFAULT_SEQUENCE;
    const window = Number.isFinite(task.window)
        ? Math.max(3, Math.min(15, Math.floor(Number(task.window))))
        : DEFAULT_WINDOW;
    return {
        sequence: sequence.length > 0 ? sequence : DEFAULT_SEQUENCE,
        window,
    };
}

function makeBars(
    residues: string[],
    profile: number[],
    activeFrom: number,
    activeTo: number,
    computedUntil: number,
    segments: Array<[number, number]>,
    done: boolean,
): VisualEntity[] {
    const inSegment = new Set<number>();
    for (const [start, end] of segments) {
        for (let index = start; index <= end; index += 1) inSegment.add(index);
    }
    return residues.map((residue, index) => {
        const value = profile[index] ?? 0;
        let state: EntityState = "idle";
        if (done) state = inSegment.has(index) ? "pivot" : "sorted";
        else if (index >= activeFrom && index <= activeTo) state = "comparing";
        else if (index < computedUntil) state = "sorted";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: residue,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: value,
            metadata: { index, residue, hydropathy: HYDROPATHY[residue] ?? 0 },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { sequence, window } = normalize(input);
    const residues = [...sequence];
    const raw = residues.map((residue) => HYDROPATHY[residue] ?? 0);
    const profile = new Array<number>(residues.length).fill(0);
    const half = Math.floor(window / 2);
    let step = 0;

    const frame = (
        description: string,
        line: number,
        activeFrom: number,
        activeTo: number,
        computedUntil: number,
        segments: Array<[number, number]> = [],
        done = false,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(residues, profile, activeFrom, activeTo, computedUntil, segments, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            sequenceLength: residues.length,
            window,
            threshold: THRESHOLD,
            hydropathy: raw.map((value) => Number(value.toFixed(4))),
            profile: profile.map((value) => Number(value.toFixed(4))),
            segments: segments.map(([start, end]) => `${start}-${end}`),
            ...extra,
        },
    });

    yield frame(`Read ${residues.length} residue(s) with a window of ${window}.`, 0, -1, -1, 0);

    for (let index = 0; index < residues.length; index += 1) {
        yield frame(
            `${residues[index]} has hydropathy ${raw[index]}.`,
            1,
            index,
            index,
            0,
            [],
            false,
            { index, value: raw[index] },
        );
    }

    let running = 0;
    for (let start = 0; start + window <= residues.length; start += 1) {
        if (start === 0) {
            running = raw.slice(0, window).reduce((sum, value) => sum + value, 0);
        } else {
            running = running - (raw[start - 1] as number) + (raw[start + window - 1] as number);
        }
        const center = start + half;
        const end = start + window - 1;
        yield frame(
            `Window ${start}..${end}: sum the ${window} residue values.`,
            2,
            start,
            end,
            start,
            [],
            false,
            { windowStart: start, windowSum: Number(running.toFixed(4)) },
        );
        const average = running / window;
        yield frame(
            `Sum ${running.toFixed(2)} over ${window} residues.`,
            3,
            start,
            end,
            start,
            [],
            false,
            { windowStart: start, windowSum: Number(running.toFixed(4)) },
        );
        profile[center] = average;
        yield frame(
            `Average ${average.toFixed(3)} stored at center ${center}.`,
            4,
            start,
            end,
            center + 1,
            [],
            false,
            { center, average: Number(average.toFixed(6)) },
        );
        yield frame(
            `${average > THRESHOLD ? "Above" : "Below"} the threshold at ${center}.`,
            5,
            start,
            end,
            center + 1,
            [],
            false,
            { center, above: average > THRESHOLD },
        );
    }

    const lastCenter = residues.length - window + half;
    const segments: Array<[number, number]> = [];
    let open = -1;
    for (let index = 0; index < residues.length; index += 1) {
        const above =
            index >= half && index <= lastCenter && (profile[index] as number) > THRESHOLD;
        if (above && open < 0) open = index;
        if (!above && open >= 0) {
            segments.push([open, index - 1]);
            open = -1;
        }
    }
    if (open >= 0) segments.push([open, lastCenter]);
    yield frame(
        segments.length > 0
            ? `Merge neighboring centers into ${segments.length} hydrophobic segment(s).`
            : "No center passes the threshold, so there is no hydrophobic segment.",
        6,
        -1,
        -1,
        residues.length,
        segments,
        false,
        { segmentCount: segments.length },
    );

    let maxIndex = Math.min(half, residues.length - 1);
    for (let index = half; index <= lastCenter; index += 1) {
        if ((profile[index] as number) > (profile[maxIndex] as number)) maxIndex = index;
    }
    yield frame(
        `Return the profile; the peak average is ${(profile[maxIndex] ?? 0).toFixed(3)} at ${maxIndex}.`,
        7,
        -1,
        -1,
        residues.length,
        segments,
        true,
        {
            maxIndex,
            maxAverage: Number((profile[maxIndex] ?? 0).toFixed(6)),
        },
    );
}

const module: AlgorithmModule = {
    id: "kyte-doolittle-hydropathy",
    name: "Kyte-Doolittle Hydropathy Plot",
    category: "computational-biology",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { sequence: DEFAULT_SEQUENCE, window: DEFAULT_WINDOW },
    visualType: "array",
    run,
    pseudocode: [
        "take the protein sequence and the window size",
        "look up each residue's hydropathy value",
        "for each window start position",
        "sum the residue values inside the window",
        "divide the sum by the window size",
        "store the average at the window's center residue",
        "group consecutive centers above the threshold into segments",
        "return the profile, the segments, and the peak average",
    ],
    education: {
        intuition:
            "A membrane is oily, so the stretches of a protein that sit inside it are rich in hydrophobic residues. Rather than trust a single residue, the method asks whether a neighborhood is hydrophobic on average, which is exactly what a sliding window measures. Plotting that average along the chain turns a sequence into a shape: high plateaus are candidate membrane-spanning helices, deep valleys are exposed loops.",
        invariants: [
            "Every window average lies between the smallest and largest residue values.",
            "The running sum after the first window equals the sum of the next window shifted by one leave-one, add-one update.",
            "A center is stored only once, and only when a complete window covers it.",
        ],
        correctness:
            "The running sum is maintained by subtracting the residue that leaves the window and adding the residue that enters, so it always equals the exact sum of the current window. Dividing by the fixed window length therefore gives the exact mean. Since the update only removes and adds the two boundary terms, the profile matches a naive recomputation for every window. Segments are maximal runs of centers whose mean exceeds the threshold, which is precisely the definition of a hydrophobic region.",
        complexityRationale:
            "There are n - w + 1 windows and each is updated with two arithmetic operations, so the profile costs linear time. Storing the per-residue values and the profile needs linear space; the frames add a constant amount of work per emitted step.",
        uses: [
            "Predicting transmembrane helices in membrane proteins",
            "Screening a translated open reading frame for hydrophobic stretches",
            "Teaching how local sequence statistics become a global profile",
        ],
        references: [
            "Kyte, J. and Doolittle, R. F., 'A simple method for displaying the hydropathic character of a protein', Journal of Molecular Biology 157(1), 1982",
            "Branden, C. and Tooze, J., Introduction to Protein Structure, Garland Science",
            "Alberts, B. et al., Molecular Biology of the Cell, chapter on membrane proteins",
        ],
        workedExample:
            "For the poly-leucine run LLLLLLL with window 7 the sum is 7 · 3.8 = 26.6 and the average is 3.8, far above 1.6, so the center is flagged as hydrophobic. Shifting by one residue leaves the sum unchanged while the window stays inside the run, which is why the plateau is flat until a hydrophilic residue enters.",
    },
};

export default module;
