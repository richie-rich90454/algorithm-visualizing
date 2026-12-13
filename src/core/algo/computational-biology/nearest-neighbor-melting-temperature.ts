/**
 * nearest-neighbor-melting-temperature.ts - DNA Melting Temperature
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The melting temperature Tm is the temperature at which half of a DNA duplex
 * has separated into single strands. The nearest-neighbor model explains the
 * duplex enthalpy dH and entropy dS as a sum of local contributions: each
 * stacked pair of base pairs contributes its own dH and dS, and the two ends
 * contribute initiation terms. The salt concentration changes the entropy,
 * and the concentration of strands changes the temperature through
 *
 *   Tm(K) = (1000 dH) / (dS + R ln(CT / 4))
 *
 * where dH is in kcal/mol, dS in cal/(mol K), R = 1.987, and CT is the total
 * strand concentration for a non-self-complementary duplex. A higher GC
 * content means more stable stacks and a higher Tm.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for a sequence of n bases
 *   Space: O(n) for the displayed bases
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One character per base, in sequence order.
 *   - The two bases of the stack being processed are YELLOW (comparing).
 *   - Stacks already folded in are GREEN (sorted); future bases stay GRAY.
 *   - meta carries dH, dS, the salt-corrected entropy, Tm, and each stack.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface StackTerm {
    dH: number;
    dS: number;
}

const STACKS: Record<string, StackTerm> = {
    AA: { dH: -7.9, dS: -22.2 },
    AT: { dH: -7.2, dS: -20.4 },
    TA: { dH: -7.2, dS: -21.3 },
    CA: { dH: -8.5, dS: -22.7 },
    GT: { dH: -8.5, dS: -22.7 },
    CT: { dH: -7.8, dS: -21.0 },
    GA: { dH: -7.8, dS: -21.0 },
    CG: { dH: -10.6, dS: -27.2 },
    GC: { dH: -10.6, dS: -27.2 },
    GG: { dH: -8.0, dS: -19.9 },
};

const COMPLEMENT: Record<string, string> = { A: "T", T: "A", C: "G", G: "C" };
const GAS_CONSTANT = 1.987;

const DEFAULT_SEQUENCE = "ACGTTGCAACGATCG";
const DEFAULT_CONCENTRATION = 2.5e-7;
const DEFAULT_SALT = 0.05;

function reverseComplement(dinucleotide: string): string {
    const first = dinucleotide[0] ?? "";
    const second = dinucleotide[1] ?? "";
    return `${COMPLEMENT[second] ?? second}${COMPLEMENT[first] ?? first}`;
}

function lookupStack(dinucleotide: string): StackTerm {
    return STACKS[dinucleotide] ?? STACKS[reverseComplement(dinucleotide)] ?? { dH: 0, dS: 0 };
}

function initiation(base: string): StackTerm {
    return base === "G" || base === "C" ? { dH: 0.1, dS: -2.8 } : { dH: 2.3, dS: 4.1 };
}

interface Task {
    sequence: string;
    concentration: number;
    salt: number;
}

function normalize(input: unknown): Task {
    const task =
        (input as { sequence?: unknown; concentration?: unknown; salt?: unknown } | null) ?? {};
    const sequence =
        typeof task.sequence === "string"
            ? task.sequence.toUpperCase().replace(/[^ACGT]/g, "")
            : DEFAULT_SEQUENCE;
    const concentration = Number.isFinite(task.concentration)
        ? Math.max(1e-12, Math.min(1, Number(task.concentration)))
        : DEFAULT_CONCENTRATION;
    const salt = Number.isFinite(task.salt)
        ? Math.max(1e-6, Math.min(5, Number(task.salt)))
        : DEFAULT_SALT;
    return { sequence: sequence.length >= 2 ? sequence : DEFAULT_SEQUENCE, concentration, salt };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { sequence, concentration, salt } = normalize(input);
    const n = sequence.length;
    let dH = 0;
    let dS = 0;
    let current = -1;
    let step = 0;
    const stacks: string[] = [];

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [...sequence].map((base, index) => {
            let state: EntityState = "idle";
            if (index === current || index === current + 1) state = "comparing";
            else if (index < current) state = "sorted";
            return {
                id: `base-${index}`,
                type: "character" as const,
                label: base,
                value: base,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, base },
            };
        });
        const denominator = dS + GAS_CONSTANT * Math.log(concentration / 4);
        const tmC = denominator < 0 && dH !== 0 ? (1000 * dH) / denominator - 273.15 : 0;
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: {
                length: n,
                dH: round6(dH),
                dS: round6(dS),
                tmC: round6(tmC),
                concentration,
                salt,
                stacks: [...stacks],
                ...extra,
            },
        };
    };

    const gc = [...sequence].filter((base) => base === "G" || base === "C").length;
    yield frame(
        `Read ${n} base(s), ${gc} of them G or C, at ${concentration} M strands and ${salt} M salt.`,
        0,
    );

    const first = initiation(sequence[0] as string);
    const last = initiation(sequence[n - 1] as string);
    dH += first.dH + last.dH;
    dS += first.dS + last.dS;
    yield frame(
        `Initiation at both ends: dH = ${round6(dH)} kcal/mol and dS = ${round6(dS)} cal/(mol K).`,
        1,
        { term: "initiation" },
    );

    for (let i = 0; i + 1 < n; i += 1) {
        current = i;
        const dinucleotide = `${sequence[i]}${sequence[i + 1]}`;
        yield frame(`Stack ${i}: ${dinucleotide} on its complement.`, 2, {
            index: i,
            stack: dinucleotide,
        });
        const term = lookupStack(dinucleotide);
        yield frame(
            `Nearest-neighbor terms for ${dinucleotide}: dH = ${term.dH}, dS = ${term.dS}.`,
            3,
            { index: i, stack: dinucleotide, dH: term.dH, dS: term.dS },
        );
        dH += term.dH;
        dS += term.dS;
        stacks.push(`${dinucleotide}:${term.dH},${term.dS}`);
        yield frame(`Running totals: dH = ${round6(dH)}, dS = ${round6(dS)}.`, 4, { index: i });
    }

    current = -1;
    const saltCorrection = 0.368 * (n - 1) * Math.log(salt);
    dS += saltCorrection;
    yield frame(`Salt correction: dS <- dS + 0.368 · ${n - 1} · ln(${salt}) = ${round6(dS)}.`, 5, {
        saltCorrection: round6(saltCorrection),
    });

    const denominator = dS + GAS_CONSTANT * Math.log(concentration / 4);
    const tmC = denominator < 0 ? (1000 * dH) / denominator - 273.15 : 0;
    yield frame(
        `Tm = 1000 · ${round6(dH)} / (${round6(dS)} + ${GAS_CONSTANT} ln(${concentration} / 4)) - 273.15 = ${round6(tmC)} C.`,
        6,
        { tmC: round6(tmC), denominator: round6(denominator) },
    );

    yield frame(
        `Done: dH = ${round6(dH)} kcal/mol, dS = ${round6(dS)} cal/(mol K), Tm = ${round6(tmC)} C.`,
        7,
        { tmC: round6(tmC) },
    );
}

const module: AlgorithmModule = {
    id: "nearest-neighbor-melting-temperature",
    name: "Nearest-Neighbor Melting Temperature",
    category: "computational-biology",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        sequence: DEFAULT_SEQUENCE,
        concentration: DEFAULT_CONCENTRATION,
        salt: DEFAULT_SALT,
    },
    visualType: "text",
    run,
    pseudocode: [
        "read the DNA sequence, the strand concentration CT, and the salt concentration",
        "set dH and dS to the terminal initiation terms",
        "for each adjacent base pair i, i+1",
        "  look up the nearest-neighbor dH and dS of the stack",
        "  add them to the running totals",
        "correct dS for salt: dS <- dS + 0.368 (L - 1) ln([Na+])",
        "Tm <- (1000 dH) / (dS + R ln(CT / 4)) - 273.15",
        "done: report dH, dS, and Tm in Celsius",
    ],
    education: {
        intuition:
            "A DNA duplex melts when thermal motion beats the stacking energy that holds it together. That energy is local: each pair of adjacent base pairs stacks like a rung on a ladder, and GC stacks are stickier than AT stacks. Summing the stack terms gives the duplex enthalpy and entropy, and the temperature at which the free energy dH - T dS crosses zero follows from them. Salt shields the charged backbone, so more salt stabilizes the duplex and raises Tm.",
        invariants: [
            "dH and dS equal the initiation terms plus the sum over all stacks processed so far.",
            "The number of stacks for a sequence of length n is n - 1.",
            "The salt correction changes dS but never dH.",
            "Tm is computed from the final totals, not from intermediate ones.",
        ],
        correctness:
            "The nearest-neighbor model assumes the duplex free energy is a sum of local stack contributions plus end effects, which is exactly the accumulation the loop performs: after stack i the totals hold the initiation terms and stacks 0..i. Once every stack is added, dS is corrected by the standard salt term and Tm solves dH - T(dS + R ln(CT/4)) = 0, so the reported temperature is the model's melting point for that sequence and concentration. Because every stack is visited once, no local contribution is missed or counted twice.",
        complexityRationale:
            "The loop touches each of the n - 1 stacks once, and each lookup and addition is constant work, so the time is linear in the sequence length. The frame stores one entity per base, giving linear space as well.",
        uses: [
            "Designing PCR primers with a target annealing temperature",
            "Choosing hybridization conditions for microarrays",
            "Predicting the stability of short oligos in the lab",
            "Comparing duplexes before running a melting assay",
        ],
        references: [
            "J. SantaLucia, A unified view of polymer, dumbbell, and oligonucleotide DNA nearest-neighbor thermodynamics, PNAS 95(4), 1998",
            "K. J. Breslauer et al., Predicting DNA duplex stability from the base sequence, PNAS 83(11), 1986",
            "J. SantaLucia and D. Hicks, The thermodynamics of DNA structural motifs, Annual Review of Biophysics, 2004",
        ],
        workedExample:
            "For ACGTTGCAACGATCG the fourteen stacks plus the two end terms give dH = -121.1 kcal/mol. The raw dS is -327.8 cal/(mol K), the salt term at 0.05 M adds -15.4, and with 0.25 uM strands the Tm is about 48.8 C. Raising the salt to 0.5 M lifts it to about 59.2 C, while a GC-rich sequence of the same length melts well above an AT-rich one.",
    },
};

export default module;
