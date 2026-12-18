/**
 * chou-fasman.ts - Chou-Fasman Secondary Structure Prediction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Secondary structure in proteins is local, so a residue's conformation can be
 * guessed from the propensity of its neighbors. Chou and Fasman measured how
 * often each residue appears in helices, sheets, and turns, giving three
 * propensities per residue (P_alpha, P_beta, P_turn). For position i this
 * module averages P_alpha over a 6-residue window, P_beta over a 5-window, and
 * P_turn over a 4-window, each window shifted to stay inside the sequence.
 *
 *   h = mean P_alpha over 6,  e = mean P_beta over 5,  t = mean P_turn over 4
 *
 * A mean at or above 1 means the window favors that structure more than chance.
 * If all three are below 1 the residue is assigned coil (C); otherwise it takes
 * the structure with the largest mean, with ties broken H > E > T so the output
 * is deterministic. This is the nucleation half of Chou-Fasman, not its full
 * extension and overlap-resolution heuristic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·(6 + 5 + 4)) = O(n) for n residues
 *   Space: O(n) for the per-position averages
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per residue; its height is the largest of h, e, and t.
 *   - The residue being processed is YELLOW (comparing).
 *   - Assigned residues are GREEN (sorted); pending ones stay GRAY (idle).
 *   - meta carries the three window means and the assignment string.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every window mean is the average of at most w table values in [0, 2].
 *   - A residue is assigned H, E, or T only when its best mean is at least 1.
 *   - The assignment string has exactly one letter per residue.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Propensity {
    alpha: number;
    beta: number;
    turn: number;
}

const TABLE: Record<string, Propensity> = {
    A: { alpha: 1.42, beta: 0.83, turn: 0.66 },
    C: { alpha: 0.7, beta: 1.19, turn: 1.19 },
    D: { alpha: 1.01, beta: 0.54, turn: 1.46 },
    E: { alpha: 1.51, beta: 0.37, turn: 0.74 },
    F: { alpha: 1.13, beta: 1.38, turn: 0.6 },
    G: { alpha: 0.57, beta: 0.75, turn: 1.56 },
    H: { alpha: 1.0, beta: 0.87, turn: 0.95 },
    I: { alpha: 1.08, beta: 1.6, turn: 0.47 },
    K: { alpha: 1.16, beta: 0.74, turn: 1.01 },
    L: { alpha: 1.21, beta: 1.3, turn: 0.59 },
    M: { alpha: 1.45, beta: 1.05, turn: 0.6 },
    N: { alpha: 0.67, beta: 0.89, turn: 1.56 },
    P: { alpha: 0.57, beta: 0.55, turn: 1.52 },
    Q: { alpha: 1.11, beta: 1.1, turn: 0.98 },
    R: { alpha: 0.98, beta: 0.93, turn: 0.95 },
    S: { alpha: 0.77, beta: 0.75, turn: 1.43 },
    T: { alpha: 0.83, beta: 1.19, turn: 0.96 },
    V: { alpha: 1.06, beta: 1.7, turn: 0.5 },
    W: { alpha: 1.08, beta: 1.37, turn: 0.96 },
    Y: { alpha: 0.69, beta: 1.47, turn: 1.14 },
};

const DEFAULT_SEQUENCE = "AELMKAALA";

function propensity(residue: string): Propensity {
    return TABLE[residue] ?? { alpha: 1, beta: 1, turn: 1 };
}

/** Mean over the w-window centered on i, shifted to stay inside the sequence. */
function windowMean(values: number[], index: number, width: number): number {
    const n = values.length;
    if (n === 0) return 0;
    const w = Math.min(width, n);
    const start = Math.max(0, Math.min(n - w, index - Math.floor(w / 2)));
    let sum = 0;
    for (let k = start; k < start + w; k += 1) sum += values[k] ?? 0;
    return sum / w;
}

function normalize(input: unknown): string[] {
    const task = (input as { sequence?: unknown } | null) ?? {};
    const raw = typeof task.sequence === "string" ? task.sequence : DEFAULT_SEQUENCE;
    const sequence = raw
        .toUpperCase()
        .replace(/[^A-Z]/g, "")
        .slice(0, 16);
    return sequence.length > 0 ? [...sequence] : [...DEFAULT_SEQUENCE];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const sequence = normalize(input);
    const n = sequence.length;
    const props = sequence.map(propensity);
    const alpha = props.map((p) => p.alpha);
    const beta = props.map((p) => p.beta);
    const turn = props.map((p) => p.turn);
    const h = new Array<number>(n).fill(Number.NaN);
    const e = new Array<number>(n).fill(Number.NaN);
    const t = new Array<number>(n).fill(Number.NaN);
    const structure: string[] = new Array<string>(n).fill("");
    let current = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = sequence.map((residue, index) => {
            const best = [h[index], e[index], t[index]]
                .filter((value): value is number => Number.isFinite(value))
                .reduce((a, b) => Math.max(a, b), 0);
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (structure[index]) state = "sorted";
            return {
                id: `residue-${index}`,
                type: "bar",
                label: `${residue}${structure[index] || "?"}`,
                value: best,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: best,
                metadata: {
                    index,
                    residue,
                    alpha: alpha[index] ?? 1,
                    beta: beta[index] ?? 1,
                    turn: turn[index] ?? 1,
                },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                sequence: sequence.join(""),
                h: h.map((value) => (Number.isFinite(value) ? Number(value.toFixed(6)) : null)),
                e: e.map((value) => (Number.isFinite(value) ? Number(value.toFixed(6)) : null)),
                t: t.map((value) => (Number.isFinite(value) ? Number(value.toFixed(6)) : null)),
                structure: structure.join(""),
                ...extra,
            },
        };
    };

    yield frame(`Read ${n} residue(s): ${sequence.join("")}.`, 0);

    for (let index = 0; index < n; index += 1) {
        current = index;
        const p = props[index] as Propensity;
        yield frame(
            `Residue ${index} ${sequence[index]}: P_alpha ${p.alpha}, P_beta ${p.beta}, P_turn ${p.turn}.`,
            1,
            { index, alpha: p.alpha, beta: p.beta, turn: p.turn },
        );
    }

    for (let index = 0; index < n; index += 1) {
        current = index;
        h[index] = windowMean(alpha, index, 6);
        yield frame(
            `Position ${index}: helix mean over 6 residues is h = ${(h[index] as number).toFixed(4)}.`,
            2,
            {
                index,
                h: Number((h[index] as number).toFixed(6)),
            },
        );
        e[index] = windowMean(beta, index, 5);
        t[index] = windowMean(turn, index, 4);
        yield frame(
            `Position ${index}: sheet mean over 5 is e = ${(e[index] as number).toFixed(4)}, turn mean over 4 is t = ${(t[index] as number).toFixed(4)}.`,
            3,
            {
                index,
                e: Number((e[index] as number).toFixed(6)),
                t: Number((t[index] as number).toFixed(6)),
            },
        );

        const best = Math.max(h[index] as number, e[index] as number, t[index] as number);
        if (best < 1) {
            structure[index] = "C";
            yield frame(
                `Position ${index}: all means are below 1 (best ${best.toFixed(4)}), so assign coil C.`,
                4,
                {
                    index,
                    best: Number(best.toFixed(6)),
                },
            );
        } else {
            yield frame(
                `Position ${index}: the best mean ${best.toFixed(4)} is at least 1, so a structure is assigned.`,
                4,
                {
                    index,
                    best: Number(best.toFixed(6)),
                },
            );
            const chosen =
                (h[index] as number) >= best - 1e-12
                    ? "H"
                    : (e[index] as number) >= best - 1e-12
                      ? "E"
                      : "T";
            structure[index] = chosen;
            yield frame(`Position ${index}: assign ${chosen} (ties are ordered H > E > T).`, 5, {
                index,
                chosen,
            });
        }

        yield frame(`Record ${structure[index]} at position ${index}: ${structure.join("")}.`, 5, {
            index,
            structure: structure.join(""),
        });
    }

    current = -1;
    yield frame(`Done: predicted secondary structure is ${structure.join("")}.`, 6, {
        finalStructure: structure.join(""),
    });
}

const module: AlgorithmModule = {
    id: "chou-fasman",
    name: "Chou-Fasman Secondary Structure",
    category: "computational-biology",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { sequence: DEFAULT_SEQUENCE },
    visualType: "array",
    run,
    pseudocode: [
        "read the protein sequence and the propensity table (P_alpha, P_beta, P_turn)",
        "for each residue r: look up (P_alpha, P_beta, P_turn)",
        "for each position i: h <- mean P_alpha over the 6-residue window around i",
        "e <- mean P_beta over the 5-window; t <- mean P_turn over the 4-window",
        "if h, e, and t are all below 1: assign coil C",
        "otherwise assign the largest mean (ties H > E > T) and record it",
        "done: return the secondary-structure string",
    ],
    education: {
        intuition:
            "Whether a stretch of protein curls into a helix or flattens into a sheet depends mostly on which residues are there and who their neighbors are. Some residues, like alanine and leucine, sit comfortably in helices; others, like glycine and proline, break them. Averaging those preferences over a short window asks a local question: does this neighborhood look more helical, more sheet-like, or more turn-like than an arbitrary stretch?",
        invariants: [
            "Each window mean averages at most w table entries and lies in [0, 2].",
            "A position receives H, E, or T only when its best mean is at least 1.",
            "The assignment string has exactly one letter per residue.",
            "Ties are resolved deterministically by the order H > E > T.",
        ],
        correctness:
            "For each position the three means are computed from exactly the residues in their shifted windows, so the reported values match the table by direct summation. The decision rule enumerates the cases: if the maximum is below one no structure is favored and coil is the neutral choice; otherwise the argmax picks the most favored structure, and the explicit comparison chain implements the stated tie order. Since every position is visited once and receives exactly one letter, the final string has one character per residue.",
        complexityRationale:
            "The helix, sheet, and turn windows inspect at most 6, 5, and 4 entries, so each position costs constant work and the run is linear. The h, e, t, and structure arrays each hold n entries.",
        uses: [
            "First-pass annotation of a new protein sequence",
            "Teaching how local propensities shape structure",
            "Sanity-checking experimentally solved structures",
            "Feature generation for secondary-structure predictors",
        ],
        references: [
            "P. Y. Chou and G. D. Fasman, 'Prediction of protein conformation', Biochemistry 13 (1974)",
            "P. Y. Chou and G. D. Fasman, 'Conformational parameters for amino acids in helical, beta-sheet, and random coil regions', Biochemistry 13 (1974)",
            "D. W. Mount, Bioinformatics: Sequence and Genome Analysis, Chapter 10",
        ],
        workedExample:
            "For the sequence AELMKAALA nearly every residue has a high P_alpha. The 6-window around the middle averages values around 1.3, while the sheet and turn windows stay lower, so those positions are assigned H. Toward a glycine or proline the helix mean would fall below one, and the position would flip to turn or coil, which is exactly why those residues are known as helix breakers.",
    },
};

export default module;
