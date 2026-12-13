/**
 * isoelectric-point.ts - Isoelectric Point by Bisection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A protein carries many ionizable groups whose protonation depends on pH.
 * Basic groups (lysine, arginine, histidine, the N-terminus) are positive when
 * protonated, acidic groups (aspartate, glutamate, cysteine, tyrosine, the
 * C-terminus) are negative when deprotonated. The net charge
 *
 *   Q(pH) = sum over bases of c / (1 + 10^(pH - pKa))
 *         - sum over acids of c / (1 + 10^(pKa - pH))
 *
 * decreases monotonically with pH, so the isoelectric point pI, the pH where
 * Q = 0, is a single root found by bisection on [0, 14].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L + I·G) for L residues, I bisection steps, G grid samples
 *   Space: O(G) for the charge curve
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per sampled pH; its value is the net charge at that pH.
 *   - The midpoint of the bracket is YELLOW (comparing).
 *   - The bracket endpoints are PURPLE (pivot); pH inside the bracket is BLUE.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Group {
    name: string;
    letter: string;
    pKa: number;
    kind: "acid" | "base";
}

const GROUPS: Group[] = [
    { name: "C-terminus", letter: "Cterm", pKa: 2.34, kind: "acid" },
    { name: "Asp", letter: "D", pKa: 3.65, kind: "acid" },
    { name: "Glu", letter: "E", pKa: 4.25, kind: "acid" },
    { name: "His", letter: "H", pKa: 6.0, kind: "base" },
    { name: "Cys", letter: "C", pKa: 8.33, kind: "acid" },
    { name: "N-terminus", letter: "Nterm", pKa: 9.69, kind: "base" },
    { name: "Tyr", letter: "Y", pKa: 10.07, kind: "acid" },
    { name: "Lys", letter: "K", pKa: 10.5, kind: "base" },
    { name: "Arg", letter: "R", pKa: 12.5, kind: "base" },
];

const DEFAULT_SEQUENCE = "MKDECHRY";
const PH_MIN = 0;
const PH_MAX = 14;
const SAMPLE_STEP = 0.5;
const TOLERANCE = 1e-6;

interface Charge {
    positive: number;
    negative: number;
    net: number;
}

function countGroups(sequence: string): Map<string, number> {
    const counts = new Map<string, number>();
    if (sequence.length > 0) {
        counts.set("Nterm", 1);
        counts.set("Cterm", 1);
    }
    for (const residue of sequence) {
        if (GROUPS.some((group) => group.letter === residue)) {
            counts.set(residue, (counts.get(residue) ?? 0) + 1);
        }
    }
    return counts;
}

function chargeAt(pH: number, counts: Map<string, number>): Charge {
    let positive = 0;
    let negative = 0;
    for (const group of GROUPS) {
        const count = counts.get(group.letter) ?? 0;
        if (count === 0) continue;
        if (group.kind === "base") positive += count / (1 + Math.pow(10, pH - group.pKa));
        else negative += count / (1 + Math.pow(10, group.pKa - pH));
    }
    return { positive, negative, net: positive - negative };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sequence?: string } | null) ?? {};
    const raw = typeof task.sequence === "string" ? task.sequence : DEFAULT_SEQUENCE;
    const sequence = raw.toUpperCase().replace(/[^A-Z]/g, "");
    const counts = countGroups(sequence);
    const sampleCount = Math.round((PH_MAX - PH_MIN) / SAMPLE_STEP) + 1;
    const samples = Array.from({ length: sampleCount }, (_, i) => PH_MIN + i * SAMPLE_STEP);
    const grid = samples.map((pH) => Number(chargeAt(pH, counts).net.toFixed(9)));
    let lo = PH_MIN;
    let hi = PH_MAX;
    let mid = (lo + hi) / 2;
    let midCharge = chargeAt(mid, counts);
    let step = 0;

    const nearest = (target: number): number =>
        Math.max(0, Math.min(sampleCount - 1, Math.round((target - PH_MIN) / SAMPLE_STEP)));

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const midIndex = nearest(mid);
        const loIndex = nearest(lo);
        const hiIndex = nearest(hi);
        const entities: VisualEntity[] = samples.map((pH, index) => {
            let state: EntityState = "idle";
            if (index === midIndex) state = "comparing";
            else if (index === loIndex || index === hiIndex) state = "pivot";
            else if (pH > lo && pH < hi) state = "active";
            return {
                id: `ph-${index}`,
                type: "bar" as const,
                label: `${pH.toFixed(1)}:${(grid[index] ?? 0).toFixed(2)}`,
                value: grid[index] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(grid[index] ?? 0),
                metadata: { index, pH, net: grid[index] ?? 0 },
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
                sequenceLength: sequence.length,
                counts: Object.fromEntries(counts),
                grid,
                lo: Number(lo.toFixed(6)),
                hi: Number(hi.toFixed(6)),
                mid: Number(mid.toFixed(6)),
                midNet: Number(midCharge.net.toFixed(9)),
                ...extra,
            },
        };
    };

    const atSeven = chargeAt(7, counts);
    yield snap(
        `Sequence of ${sequence.length} residue(s); ${counts.size} distinct ionizable group type(s) counted.`,
        0,
    );
    yield snap(`Net charge at a pH is positive minus negative: Q(7) = ${atSeven.net.toFixed(3)}.`, 1);
    yield snap(`At pH 7 the basic groups contribute +${atSeven.positive.toFixed(3)}.`, 2);
    yield snap(`At pH 7 the acidic groups contribute -${atSeven.negative.toFixed(3)}.`, 3);
    yield snap("Bracket the root with lo = 0 and hi = 14, where Q is positive and negative.", 4);

    while (hi - lo > TOLERANCE) {
        yield snap(`Bracket [${lo.toFixed(4)}, ${hi.toFixed(4)}] is wider than the tolerance.`, 5);
        mid = (lo + hi) / 2;
        midCharge = chargeAt(mid, counts);
        if (midCharge.net > 0) lo = mid;
        else hi = mid;
        yield snap(
            `mid = ${mid.toFixed(4)} gives Q = ${midCharge.net.toFixed(4)}; keep the half that still brackets the root.`,
            6,
            { side: midCharge.net > 0 ? "left" : "right" },
        );
    }

    const pi = (lo + hi) / 2;
    yield snap(`Done: pI = ${pi.toFixed(6)} with Q = ${chargeAt(pi, counts).net.toFixed(6)}.`, 7, {
        pi: Number(pi.toFixed(9)),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every ionizable group is a switch that flips with pH: basic groups hold a proton and stay positive at low pH, acidic groups lose one and turn negative at high pH. Adding up all the switches gives a net charge that falls smoothly as pH rises. The isoelectric point is the pH where the positives and negatives exactly cancel, so the protein stops migrating in an electric field.",
        invariants: [
            "The net charge Q(pH) is strictly decreasing in pH.",
            "Q(lo) is positive and Q(hi) is negative for the bracket at every step.",
            "The root stays inside [lo, hi] after every bisection step.",
        ],
        correctness:
            "Each base contributes c/(1 + 10^(pH - pKa)), which decreases from c to 0 as pH rises, and each acid contributes -c/(1 + 10^(pKa - pH)), which decreases from 0 to -c. A sum of decreasing terms is decreasing, so Q has at most one root. The bracket is initialized around it, and each step keeps the endpoint whose Q has the same sign as Q(mid), so the root remains bracketed while the interval halves. The width shrinks below any tolerance, and its midpoint converges to the unique zero.",
        complexityRationale:
            "Counting residues is one pass over the sequence. Evaluating Q touches the at most nine group types, and the charge curve evaluates it at G grid samples once. Bisection does O(log2(14 / tolerance)) steps, each O(1), so the total is O(L + G + log(1/tolerance)). Only the G-sample curve is stored, giving O(G) space.",
        uses: [
            "Predicting a protein's migration in isoelectric focusing and 2D gels",
            "Choosing buffer pH for purification and crystallization",
            "QC of recombinant proteins against a computed pI",
            "Estimating net charge in formulations and drug delivery",
        ],
        references: [
            "P. G. Righetti, Isoelectric Focusing: Theory, Methodology and Applications, Elsevier, 1983",
            "L. Stryer, Biochemistry, Chapter on amino acids and proteins",
            "ExPASy Compute pI/Mw tool, SIB Swiss Institute of Bioinformatics",
        ],
        workedExample:
            "For the peptide MKDECHRY the groups are one each of D, E, C, Y (acidic) and K, R, H (basic) plus both termini. Near pH 7 the acidic groups are mostly deprotonated and negative while K and R remain positive, so Q is still positive; by pH 9 histidine has deprotonated and Q crosses zero. Bisection narrows the crossing to a pI of about seven and a half, where the positives and negatives balance.",
    },
    id: "isoelectric-point",
    name: "Isoelectric Point (Bisection)",
    category: "computational-biology",
    complexity: { time: "O(L + I·G)", space: "O(G)" },
    defaultInput: { sequence: DEFAULT_SEQUENCE },
    visualType: "array",
    run,
    pseudocode: [
        "read the protein sequence and count ionizable residues",
        "charge(pH) <- positive(pH) - negative(pH)",
        "positive(pH) <- sum over basic groups of count / (1 + 10^(pH - pKa))",
        "negative(pH) <- sum over acidic groups of count / (1 + 10^(pKa - pH))",
        "set lo <- 0 and hi <- 14, which bracket the root",
        "while hi - lo > tolerance",
        "  mid <- (lo + hi) / 2; if charge(mid) > 0 then lo <- mid else hi <- mid",
        "done: report pI <- (lo + hi) / 2",
    ],
};

export default module;
