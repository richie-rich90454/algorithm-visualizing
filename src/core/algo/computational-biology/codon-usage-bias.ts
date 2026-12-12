/**
 * codon-usage-bias.ts – Relative Synonymous Codon Usage
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The genetic code is redundant: several codons translate to the same amino
 * acid. A coding sequence does not use them equally. For every codon the
 * relative synonymous codon usage (RSCU) divides its observed count by the
 * count expected if all codons of its amino acid family were used equally.
 * RSCU = 1 means no bias, values above 1 mean over-representation, values below
 * 1 mean under-representation, and the RSCU values of a family average to 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L) – one pass over the sequence plus one pass over 64 codons
 *   Space: O(1) – fixed-size count tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per distinct codon observed, labeled by codon and amino acid.
 *   - During counting the bar height is the raw count.
 *   - In the final phase the height is the RSCU value.
 *   - The codon being processed is YELLOW; finished codons are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Within every amino acid family the RSCU values sum to the family size.
 *   - A family that uses only one codon gives that codon an RSCU equal to the
 *     number of codons in the family.
 *   - A codon never observed has RSCU 0.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const GENETIC_CODE: Record<string, string> = {
    TTT: "F",
    TTC: "F",
    TTA: "L",
    TTG: "L",
    CTT: "L",
    CTC: "L",
    CTA: "L",
    CTG: "L",
    ATT: "I",
    ATC: "I",
    ATA: "I",
    ATG: "M",
    GTT: "V",
    GTC: "V",
    GTA: "V",
    GTG: "V",
    TCT: "S",
    TCC: "S",
    TCA: "S",
    TCG: "S",
    CCT: "P",
    CCC: "P",
    CCA: "P",
    CCG: "P",
    ACT: "T",
    ACC: "T",
    ACA: "T",
    ACG: "T",
    GCT: "A",
    GCC: "A",
    GCA: "A",
    GCG: "A",
    TAT: "Y",
    TAC: "Y",
    TAA: "*",
    TAG: "*",
    CAT: "H",
    CAC: "H",
    CAA: "Q",
    CAG: "Q",
    AAT: "N",
    AAC: "N",
    AAA: "K",
    AAG: "K",
    GAT: "D",
    GAC: "D",
    GAA: "E",
    GAG: "E",
    TGT: "C",
    TGC: "C",
    TGA: "*",
    TGG: "W",
    CGT: "R",
    CGC: "R",
    CGA: "R",
    CGG: "R",
    AGT: "S",
    AGC: "S",
    AGA: "R",
    AGG: "R",
    GGT: "G",
    GGC: "G",
    GGA: "G",
    GGG: "G",
};

const FAMILY_CODONS = new Map<string, string[]>();
for (const codon of Object.keys(GENETIC_CODE).sort()) {
    const aminoAcid = GENETIC_CODE[codon] as string;
    if (!FAMILY_CODONS.has(aminoAcid)) FAMILY_CODONS.set(aminoAcid, []);
    (FAMILY_CODONS.get(aminoAcid) as string[]).push(codon);
}

const DEFAULT_SEQUENCE = "ATGGCCCTGTTACTGGCCTAA";

function makeBars(
    codons: string[],
    values: Map<string, number>,
    current: string | null,
    done: boolean,
): VisualEntity[] {
    return codons.map((codon, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${codon} ${GENETIC_CODE[codon]}`,
        value: values.get(codon) ?? 0,
        state: (done || codon !== current
            ? done
                ? "sorted"
                : "idle"
            : "comparing") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: values.get(codon) ?? 0,
        metadata: { index, codon, aminoAcid: GENETIC_CODE[codon] as string },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sequence?: string } | null) ?? {};
    const sequence = (task.sequence ?? DEFAULT_SEQUENCE).toUpperCase().replace(/[^ACGT]/g, "");

    const codonList: string[] = [];
    for (let index = 0; index + 3 <= sequence.length; index += 3) {
        codonList.push(sequence.slice(index, index + 3));
    }
    const counts = new Map<string, number>();
    for (const codon of codonList) counts.set(codon, (counts.get(codon) ?? 0) + 1);
    const observed = [...counts.keys()].sort((a, b) => {
        const aaA = GENETIC_CODE[a] as string;
        const aaB = GENETIC_CODE[b] as string;
        return aaA === aaB ? (a < b ? -1 : a > b ? 1 : 0) : aaA < aaB ? -1 : 1;
    });
    const familyTotals = new Map<string, number>();
    for (const codon of observed) {
        const aa = GENETIC_CODE[codon] as string;
        familyTotals.set(aa, (familyTotals.get(aa) ?? 0) + (counts.get(codon) ?? 0));
    }
    const expected = new Map<string, number>();
    for (const codon of observed) {
        const aa = GENETIC_CODE[codon] as string;
        expected.set(codon, (familyTotals.get(aa) ?? 0) / (FAMILY_CODONS.get(aa)?.length ?? 1));
    }
    const rscu = new Map<string, number>();
    for (const codon of observed) {
        const exp = expected.get(codon) ?? 0;
        rscu.set(codon, exp > 0 ? (counts.get(codon) ?? 0) / exp : 0);
    }

    const display = new Map<string, number>();
    let step = 0;
    const snap = (
        description: string,
        line: number,
        current: string | null = null,
        done = false,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(observed, display, current, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            codons: codonList.length,
            distinct: observed.length,
            counts: Object.fromEntries(counts),
            familyTotals: Object.fromEntries(familyTotals),
            expected: Object.fromEntries(
                [...expected].map(([key, value]) => [key, Number(value.toFixed(6))]),
            ),
            rscu: Object.fromEntries(
                [...rscu].map(([key, value]) => [key, Number(value.toFixed(6))]),
            ),
            ...meta,
        },
    });

    yield snap(
        `Coding sequence of ${sequence.length} bases splits into ${codonList.length} complete codon(s).`,
        0,
    );

    if (codonList.length === 0) {
        yield snap("Fewer than three bases: there is no complete codon to count.", 6, null, true);
        return;
    }

    for (const codon of observed) {
        display.set(codon, counts.get(codon) ?? 0);
        yield snap(
            `Count ${codon} (${GENETIC_CODE[codon]}): ${counts.get(codon)} occurrence(s).`,
            1,
            codon,
            false,
            { counted: codon, count: counts.get(codon) ?? 0 },
        );
    }

    for (const [aminoAcid, codons] of [...FAMILY_CODONS].filter(([aa]) => familyTotals.has(aa))) {
        yield snap(
            `Family ${aminoAcid} has ${codons.length} codon(s) and total count ${familyTotals.get(aminoAcid)}.`,
            2,
            null,
            false,
            { family: aminoAcid, familySize: codons.length },
        );
    }

    yield snap(
        `Family totals: ${[...familyTotals].map(([aa, total]) => `${aa}=${total}`).join(", ")}.`,
        3,
        null,
        false,
        { families: familyTotals.size },
    );

    yield snap(
        `Expected count per codon is its family total divided by the family size: ${observed
            .map((codon) => `${codon}=${(expected.get(codon) ?? 0).toFixed(3)}`)
            .join(", ")}.`,
        4,
        null,
        false,
    );

    for (const codon of observed) {
        display.set(codon, rscu.get(codon) ?? 0);
        yield snap(
            `RSCU of ${codon} is ${counts.get(codon) ?? 0} / ${(expected.get(codon) ?? 0).toFixed(3)} = ${(rscu.get(codon) ?? 0).toFixed(3)}.`,
            5,
            codon,
        );
    }

    const mostBiased = observed.reduce(
        (best, codon) => ((rscu.get(codon) ?? 0) > (rscu.get(best) ?? 0) ? codon : best),
        observed[0] as string,
    );
    yield snap(
        `Done: ${mostBiased} (${GENETIC_CODE[mostBiased]}) is the most over-represented codon at RSCU ${(rscu.get(mostBiased) ?? 0).toFixed(3)}.`,
        6,
        null,
        true,
        { mostBiased, mostBiasedRscu: Number((rscu.get(mostBiased) ?? 0).toFixed(6)) },
    );
}

const module: AlgorithmModule = {
    id: "codon-usage-bias",
    name: "Codon Usage Bias (RSCU)",
    category: "computational-biology",
    complexity: { time: "O(L)", space: "O(1)" },
    defaultInput: { sequence: DEFAULT_SEQUENCE },
    visualType: "array",
    run,
    pseudocode: [
        "read coding sequence S and split it into consecutive triples",
        "count every codon c: count[c] ← count[c] + 1",
        "group codons by the amino acid family they translate to",
        "family total ← Σ count[c] over the family; family size ← number of codons",
        "expected[c] ← family total / family size",
        "RSCU[c] ← count[c] / expected[c]; 1 means no bias",
        "done: report the most over-represented codon",
    ],
    education: {
        intuition:
            "Sixty-four codons encode twenty amino acids plus stop signals, so most amino acids have several synonymous codons. If a genome used them indifferently each codon of a family would appear equally often. Dividing the observed count by that equal-share expectation gives a scale-free number: one for no preference, above one for a favored codon, below one for an avoided one. Because the shares of a family are normalized by their own total, the RSCU values of a family always average to one.",
        invariants: [
            "RSCU values are nonnegative.",
            "For each amino acid family the RSCU values sum to the number of codons in the family.",
            "A codon with count zero has RSCU zero.",
        ],
        correctness:
            "Within a family with total T and s synonymous codons, the no-bias expectation for each codon is T/s. The observed share is count, so count divided by T/s compares the actual usage with that expectation. Summing over the family gives (s/T) times the family total, which is exactly s. Hence the values are centered on one in the aggregate, and a single used codon receives s, the strongest possible over-representation.",
        complexityRationale:
            "The sequence is scanned once to form codons and the count table has at most 64 entries. Family totals and expectations are computed over the observed codons, a constant-size set. All tables are fixed size, so space is constant.",
        uses: [
            "Studying translational selection and codon adaptation",
            "Optimizing heterologous gene expression",
            "Comparing codon bias across species or genes",
            "Diagnosing sequencing frame errors in coding regions",
        ],
        references: [
            "P. M. Sharp and W.-H. Li, The codon adaptation index, Nucleic Acids Research 15 (1987)",
            "P. M. Sharp, M. Tuohy and K. R. Mosurski, Codon usage in yeast, Nucleic Acids Research 14 (1986)",
            "J. H. Gillespie, The causes and consequences of codon bias, Evolution (1991)",
        ],
        workedExample:
            "For the sequence ATG GCC CTG TTA CTG GCC TAA the leucine family is used three times: CTG twice and TTA once. Its size is six, so the expected count is 3/6 = 0.5. RSCU is 2/0.5 = 4 for CTG and 1/0.5 = 2 for TTA, and 4 + 2 = 6 equals the family size. The alanine codon GCC appears twice with family size four, so its RSCU is 4.",
    },
};

export default module;
