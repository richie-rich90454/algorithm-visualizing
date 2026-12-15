/**
 * abba-baba-test.ts - ABBA-BABA Test (Patterson's D Statistic)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For four taxa grouped as ((P1, P2), P3) with an outgroup O, incomplete
 * lineage sorting produces the two discordant site patterns ABBA and BABA in
 * equal numbers. Gene flow between P3 and one of P1 or P2 breaks that
 * symmetry. The test counts both patterns over biallelic sites and reports
 * D = (ABBA - BABA) / (ABBA + BABA), where A is the allele seen in O. A value
 * near zero is consistent with no introgression; a clear deviation points to
 * excess sharing with one of the two taxa.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m) - one pass over m sites
 *   Space: O(1) beyond the input sequences
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current site column is YELLOW (comparing).
 *   - Sites that counted as ABBA or BABA turn GREEN (sorted).
 *   - Other sites stay GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - D lies in [-1, 1] whenever ABBA + BABA is positive.
 *   - Swapping P1 and P2 negates D.
 *   - D is 0 when the two patterns are equally frequent.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";

interface AbbaInput {
    taxa?: { p1: string; p2: string; p3: string; out: string };
    sequences?: Record<string, string>;
}

const DEFAULT_TAXA = { p1: "P1", p2: "P2", p3: "P3", out: "O" };
const DEFAULT_SEQUENCES: Record<string, string> = {
    P1: "AAABAA",
    P2: "BBBAAA",
    P3: "BBBBAB",
    O: "AAAAAB",
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AbbaInput | null) ?? {};
    const taxa = task.taxa ?? DEFAULT_TAXA;
    const sequences = task.sequences ?? DEFAULT_SEQUENCES;
    const order = [taxa.p1, taxa.p2, taxa.p3, taxa.out];
    const rows = order.map((taxon) => ({
        taxon,
        seq: typeof sequences[taxon] === "string" ? (sequences[taxon] as string) : "",
    }));
    const sites = rows.length === 0 ? 0 : Math.min(...rows.map((row) => row.seq.length));

    const stateOf = new Map<string, EntityState>();
    for (let row = 0; row < rows.length; row += 1) {
        for (let col = 0; col < sites; col += 1) {
            stateOf.set(`${row}-${col}`, "unvisited");
        }
    }

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        column = -1,
    ): VisualFrame => {
        const entities = [] as VisualFrame["entities"];
        for (let row = 0; row < rows.length; row += 1) {
            const entry = rows[row];
            if (entry === undefined) {
                continue;
            }
            for (let col = 0; col < sites; col += 1) {
                const key = `${row}-${col}`;
                const base = stateOf.get(key) ?? "unvisited";
                entities.push({
                    id: `cell-${entry.taxon}-${col}`,
                    type: "cell",
                    label: entry.seq[col] ?? "",
                    value: entry.seq[col] ?? "",
                    state: col === column ? "comparing" : base,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, taxon: entry.taxon },
                });
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { rows: rows.length, cols: sites, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Read four sequences of ${sites} site(s): ${order.join(", ")}.`,
        0,
        { taxa: order.join(",") },
    );

    let abba = 0;
    let baba = 0;
    let informative = 0;

    for (let col = 0; col < sites; col += 1) {
        const alleles = rows.map((row) => row.seq[col] ?? "?");
        const p1 = alleles[0] as string;
        const p2 = alleles[1] as string;
        const p3 = alleles[2] as string;
        const out = alleles[3] as string;
        yield emit(
            `Site ${col}: P1=${p1}, P2=${p2}, P3=${p3}, O=${out}; the outgroup allele is A=${out}.`,
            1,
            { site: col },
            col,
        );

        const distinct = new Set(alleles);
        if (alleles.includes("?") || distinct.size !== 2) {
            yield emit(`Site ${col} has ${distinct.size} allele(s); skip it.`, 2, {
                site: col,
                skipped: true,
            }, col);
            continue;
        }

        informative += 1;
        const other = [...distinct].find((allele) => allele !== out) as string;
        if (p1 === out && p2 === other && p3 === other) {
            abba += 1;
            stateOf.set(`0-${col}`, "sorted");
            stateOf.set(`1-${col}`, "sorted");
            stateOf.set(`2-${col}`, "sorted");
            yield emit(
                `Site ${col} is ABBA: P1 matches O while P2 and P3 match each other. ABBA = ${abba}.`,
                3,
                { site: col, abba, baba },
                col,
            );
        } else if (p2 === out && p1 === other && p3 === other) {
            baba += 1;
            stateOf.set(`0-${col}`, "sorted");
            stateOf.set(`1-${col}`, "sorted");
            stateOf.set(`2-${col}`, "sorted");
            yield emit(
                `Site ${col} is BABA: P2 matches O while P1 and P3 match each other. BABA = ${baba}.`,
                4,
                { site: col, abba, baba },
                col,
            );
        }
    }

    if (abba === 0) {
        yield emit("No ABBA site was found, so the ABBA count is 0.", 3, { abba, baba });
    }
    if (baba === 0) {
        yield emit("No BABA site was found, so the BABA count is 0.", 4, { abba, baba });
    }

    const total = abba + baba;
    const d = total === 0 ? 0 : (abba - baba) / total;
    yield emit(
        `D = (ABBA - BABA) / (ABBA + BABA) = (${abba} - ${baba}) / ${total} = ${d.toFixed(4)}.`,
        5,
        { abba, baba, d: Number(d.toFixed(6)), informative },
    );
    yield emit(
        total === 0
            ? "No informative sites: D is undefined and reported as 0."
            : `Across ${informative} informative site(s), D = ${d.toFixed(4)}; values near zero show no introgression signal.`,
        6,
        { abba, baba, d: Number(d.toFixed(6)), informative },
    );
}

const module: AlgorithmModule = {
    id: "abba-baba-test",
    name: "ABBA-BABA Test",
    category: "tree",
    complexity: { time: "O(m)", space: "O(1)" },
    defaultInput: { taxa: DEFAULT_TAXA, sequences: DEFAULT_SEQUENCES },
    visualType: "grid",
    run,
    pseudocode: [
        "read the four aligned sequences P1, P2, P3, O",
        "at each site, let A be the allele carried by the outgroup O",
        "skip the site unless exactly two alleles are present",
        "count ABBA when P1 = A and P2 = P3 = B",
        "count BABA when P2 = A and P1 = P3 = B",
        "compute D = (ABBA - BABA) / (ABBA + BABA)",
        "report D; values near zero show no introgression signal",
    ],
    education: {
        intuition:
            "On the tree ((P1, P2), P3) with outgroup O, discordant sites come in two mirror patterns. ABBA groups P2 with P3, and BABA groups P1 with P3. Under pure incomplete lineage sorting the two are equally likely, so their difference has expectation zero. If P3 exchanged genes with P2 more than with P1, ABBA becomes too common, and D turns positive; the reverse turns it negative.",
        invariants: [
            "Every counted site is biallelic and uses the outgroup allele as A.",
            "ABBA and BABA are mutually exclusive at one site.",
            "D changes sign if P1 and P2 are exchanged.",
        ],
        correctness:
            "At a biallelic site the outgroup fixes which allele is ancestral, so the remaining configuration is one of a small set. The conditions P1 = A, P2 = P3 = B and P2 = A, P1 = P3 = B select exactly the two discordant patterns, and they cannot both hold. Summing over independent sites gives the counts, and the normalizing denominator makes D scale-free. Under the null of no gene flow the two counts have equal expectation, so D is centered at zero, while excess sharing with P3 inflates one count and moves D away from zero.",
        complexityRationale:
            "Each site is read once and only a constant number of counters changes, so the pass is linear in the number of sites. Beyond the input sequences only the two counts, the site index, and the final statistic are stored.",
        uses: [
            "Detecting introgression between species in genomic data",
            "Screening candidate hybridization events before deeper analysis",
            "Teaching how incomplete lineage sorting creates discordant sites",
        ],
        references: [
            "N. Patterson, D. Reich and others, Ancient admixture in human history, Genetics 192 (2012), 1065-1093",
            "E. Durand, N. Patterson, D. Reich and M. Slatkin, Testing for ancient admixture between closely related populations, Molecular Biology and Evolution 28 (2011), 2239-2252",
            "J. Felsenstein, Inferring Phylogenies, Sinauer, 2004",
        ],
        workedExample:
            "The default sequences give ABBA at three sites and BABA at one. Then D = (3 - 1) / (3 + 1) = 0.5. A positive value of this size suggests that P3 shares more derived alleles with P2 than with P1, the signature of gene flow between P3 and P2.",
    },
};

export default module;
