/**
 * ka-ks-ratio.ts - Ka/Ks Ratio (Nei-Gojobori)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Comparing two coding sequences, some changes are silent and some alter the
 * protein. Ka is the nonsynonymous substitution rate and Ks the synonymous
 * rate; their ratio measures selective pressure, with Ka/Ks < 1 indicating
 * purifying selection and > 1 positive selection.
 *
 * The Nei-Gojobori method counts sites and differences per codon. At each of
 * a codon's three positions the three possible substitutions are classified
 * against the genetic code, giving a synonymous fraction s and a
 * nonsynonymous fraction 1 - s. Summing over codons gives S and N, averaged
 * over the two sequences. For a codon pair, every shortest mutation path is
 * walked, a step that keeps the amino acid is synonymous and any other is
 * nonsynonymous, and the counts are averaged over paths to give Sd and Nd.
 *
 *   Ka = Nd / N        Ks = Sd / S
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L) for L codons, with a constant 6 paths per codon pair
 *   Space: O(L) for the per-codon records and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two rows of nucleotide cells, one per aligned sequence.
 *   - The codon under study is YELLOW (comparing); finished codons are GREEN.
 *   - meta carries the site totals, the difference totals, the rates, and the
 *     per-pair pathway detail.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const CODON_TABLE: Record<string, string> = {
    TTT: "F", TTC: "F", TTA: "L", TTG: "L",
    CTT: "L", CTC: "L", CTA: "L", CTG: "L",
    ATT: "I", ATC: "I", ATA: "I", ATG: "M",
    GTT: "V", GTC: "V", GTA: "V", GTG: "V",
    TCT: "S", TCC: "S", TCA: "S", TCG: "S",
    CCT: "P", CCC: "P", CCA: "P", CCG: "P",
    ACT: "T", ACC: "T", ACA: "T", ACG: "T",
    GCT: "A", GCC: "A", GCA: "A", GCG: "A",
    TAT: "Y", TAC: "Y", TAA: "*", TAG: "*",
    CAT: "H", CAC: "H", CAA: "Q", CAG: "Q",
    AAT: "N", AAC: "N", AAA: "K", AAG: "K",
    GAT: "D", GAC: "D", GAA: "E", GAG: "E",
    TGT: "C", TGC: "C", TGA: "*", TGG: "W",
    CGT: "R", CGC: "R", CGA: "R", CGG: "R",
    AGT: "S", AGC: "S", AGA: "R", AGG: "R",
    GGT: "G", GGC: "G", GGA: "G", GGG: "G",
};

const BASES = ["A", "C", "G", "T"];
const DEFAULT_SEQ_A = "TTTGGT";
const DEFAULT_SEQ_B = "TTCGAT";

const aminoAcid = (codon: string): string => CODON_TABLE[codon] ?? "?";

function cleanSequence(value: unknown): string {
    if (typeof value !== "string") return "";
    return value.toUpperCase().replace(/[^ACGT]/g, "");
}

/** Synonymous and nonsynonymous site counts for one codon. */
function codonSites(codon: string): { syn: number; non: number } {
    let syn = 0;
    for (let position = 0; position < 3; position += 1) {
        let synonymous = 0;
        for (const base of BASES) {
            if (base === codon[position]) continue;
            const neighbor = codon.slice(0, position) + base + codon.slice(position + 1);
            if (aminoAcid(neighbor) === aminoAcid(codon)) synonymous += 1;
        }
        syn += synonymous / 3;
    }
    return { syn, non: 3 - syn };
}

function permutations(values: number[]): number[][] {
    if (values.length <= 1) return [values];
    const result: number[][] = [];
    values.forEach((value, index) => {
        const rest = [...values.slice(0, index), ...values.slice(index + 1)];
        for (const tail of permutations(rest)) result.push([value, ...tail]);
    });
    return result;
}

/** Average synonymous and nonsynonymous steps over the shortest paths. */
function codonDifferences(from: string, to: string): { syn: number; non: number; paths: number } {
    const diffs: number[] = [];
    for (let position = 0; position < 3; position += 1) {
        if (from[position] !== to[position]) diffs.push(position);
    }
    if (diffs.length === 0) return { syn: 0, non: 0, paths: 1 };
    let synTotal = 0;
    let nonTotal = 0;
    let valid = 0;
    for (const order of permutations(diffs)) {
        let current = from;
        let syn = 0;
        let non = 0;
        let ok = true;
        for (const position of order) {
            const next = current.slice(0, position) + to[position] + current.slice(position + 1);
            if (aminoAcid(next) === "*" && aminoAcid(current) !== "*") {
                ok = false;
                break;
            }
            if (aminoAcid(next) === aminoAcid(current)) syn += 1;
            else non += 1;
            current = next;
        }
        if (ok) {
            synTotal += syn;
            nonTotal += non;
            valid += 1;
        }
    }
    if (valid === 0) return { syn: 0, non: 0, paths: 0 };
    return { syn: synTotal / valid, non: nonTotal / valid, paths: valid };
}

interface Task {
    seqA: string;
    seqB: string;
}

function normalize(input: unknown): Task {
    const task = (input as { seqA?: unknown; seqB?: unknown } | null) ?? {};
    let seqA = cleanSequence(task.seqA);
    let seqB = cleanSequence(task.seqB);
    const length = Math.min(seqA.length, seqB.length);
    const usable = length - (length % 3);
    if (usable >= 3) {
        seqA = seqA.slice(0, usable);
        seqB = seqB.slice(0, usable);
        return { seqA, seqB };
    }
    return { seqA: DEFAULT_SEQ_A, seqB: DEFAULT_SEQ_B };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { seqA, seqB } = normalize(input);
    const codons = seqA.length / 3;
    let synSites = 0;
    let nonSites = 0;
    let synDiff = 0;
    let nonDiff = 0;
    const pairs: Array<{ index: number; from: string; to: string; syn: number; non: number; paths: number }> = [];
    let currentCodon = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (const [row, sequence] of [seqA, seqB].entries()) {
            for (let col = 0; col < sequence.length; col += 1) {
                const codonIndex = Math.floor(col / 3);
                let state: EntityState = "idle";
                if (codonIndex === currentCodon) state = "comparing";
                else if (codonIndex < currentCodon) state = "sorted";
                entities.push({
                    id: `${row === 0 ? "a" : "b"}-${col}`,
                    type: "cell",
                    label: sequence[col] as string,
                    value: sequence[col] as string,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, codon: codonIndex },
                });
            }
        }
        const ka = nonSites > 0 ? nonDiff / nonSites : 0;
        const ks = synSites > 0 ? synDiff / synSites : 0;
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 2,
                cols: seqA.length,
                S: round6(synSites),
                N: round6(nonSites),
                Sd: round6(synDiff),
                Nd: round6(nonDiff),
                Ka: round6(ka),
                Ks: round6(ks),
                ratio: ks > 0 ? round6(ka / ks) : null,
                pairs: pairs.map((pair) => ({ ...pair })),
                ...extra,
            },
        };
    };

    yield frame(`Align ${codons} codon(s): ${seqA} versus ${seqB}.`, 0);

    let seqSyn = 0;
    let seqNon = 0;
    for (const [label, sequence] of [["A", seqA], ["B", seqB]] as const) {
        seqSyn = 0;
        seqNon = 0;
        for (let index = 0; index < codons; index += 1) {
            currentCodon = index;
            const codon = sequence.slice(index * 3, index * 3 + 3);
            const sites = codonSites(codon);
            seqSyn += sites.syn;
            seqNon += sites.non;
            yield frame(
                `Sequence ${label} codon ${index} = ${codon} (${aminoAcid(codon)}): s = ${round6(sites.syn)}, n = ${round6(sites.non)}.`,
                1,
                { sequence: label, codon: index, codonText: codon, s: round6(sites.syn), n: round6(sites.non) },
            );
        }
        synSites += seqSyn;
        nonSites += seqNon;
    }

    synSites /= 2;
    nonSites /= 2;
    yield frame(`Average over both sequences: S = ${round6(synSites)}, N = ${round6(nonSites)}.`, 2, {
        S: round6(synSites),
        N: round6(nonSites),
    });

    for (let index = 0; index < codons; index += 1) {
        currentCodon = index;
        const from = seqA.slice(index * 3, index * 3 + 3);
        const to = seqB.slice(index * 3, index * 3 + 3);
        const diff = codonDifferences(from, to);
        pairs.push({ index, from, to, syn: round6(diff.syn), non: round6(diff.non), paths: diff.paths });
        synDiff += diff.syn;
        nonDiff += diff.non;
        yield frame(
            `Pair ${index}: ${from} (${aminoAcid(from)}) versus ${to} (${aminoAcid(to)}) over ${diff.paths} valid path(s) gives Sd = ${round6(diff.syn)}, Nd = ${round6(diff.non)}.`,
            3,
            { codon: index, from, to, pathSyn: round6(diff.syn), pathNon: round6(diff.non), paths: diff.paths },
        );
    }

    yield frame(`Differences summed over codon pairs: Sd = ${round6(synDiff)}, Nd = ${round6(nonDiff)}.`, 4, {
        Sd: round6(synDiff),
        Nd: round6(nonDiff),
    });

    const ka = nonSites > 0 ? nonDiff / nonSites : 0;
    const ks = synSites > 0 ? synDiff / synSites : 0;
    yield frame(
        `Rates: Ka = Nd / N = ${round6(ka)}, Ks = Sd / S = ${round6(ks)}${ks === 0 ? " (Ks is zero, the ratio is undefined)" : ""}.`,
        5,
        { Ka: round6(ka), Ks: round6(ks) },
    );

    currentCodon = -1;
    yield frame(
        ks > 0
            ? `Done: Ka/Ks = ${round6(ka / ks)}; ${ka / ks < 1 ? "purifying selection" : ka / ks > 1 ? "positive selection" : "neutral"}.`
            : `Done: Ka = ${round6(ka)} with Ks = 0, so no ratio is reported.`,
        6,
        { Ka: round6(ka), Ks: round6(ks), ratio: ks > 0 ? round6(ka / ks) : null },
    );
}

const module: AlgorithmModule = {
    id: "ka-ks-ratio",
    name: "Ka/Ks Ratio (Nei-Gojobori)",
    category: "computational-biology",
    complexity: { time: "O(L)", space: "O(L)" },
    defaultInput: { seqA: DEFAULT_SEQ_A, seqB: DEFAULT_SEQ_B },
    visualType: "grid",
    run,
    pseudocode: [
        "read two aligned coding sequences and the genetic code",
        "for each codon and site, count the synonymous and nonsynonymous neighbors",
        "S <- mean synonymous sites, N <- mean nonsynonymous sites over both sequences",
        "for each aligned codon pair, enumerate the shortest mutation paths",
        "Sd <- mean synonymous steps, Nd <- mean nonsynonymous steps over the paths",
        "Ka <- Nd / N and Ks <- Sd / S",
        "done: report Ka, Ks, and their ratio",
    ],
    education: {
        intuition:
            "A DNA change that swaps one amino acid for another is visible to selection, while a change that leaves the protein identical is nearly neutral. Comparing the two rates separates the two forces: the synonymous rate Ks acts as a molecular clock, and Ka measures how fast the protein itself changes. When Ka is far below Ks, the protein is being conserved; when Ka exceeds Ks, diversity is being favored.",
        invariants: [
            "S + N equals three times the number of codons, because every site is fully synonymous or fully nonsynonymous.",
            "A codon pair that differs at d positions has exactly d steps on every shortest path.",
            "Sd and Nd over one pair never exceed the number of differing positions.",
            "A pair with no differences contributes zero to both Sd and Nd.",
        ],
        correctness:
            "The site count is the expected number of synonymous positions under a uniform single-nucleotide mutation model: at each site the fraction of the three neighbors that keep the amino acid is exactly that expectation. For differences, every shortest path from one codon to the other is a legal order of the differing positions, and averaging the synonymous and nonsynonymous steps over all paths gives the expected count under the same model, which is the Nei-Gojobori definition. The ratios then standardize those counts by the opportunity for each kind of change. The test recomputes the site counts by brute-force mutation and the difference counts by independent path enumeration, and checks that S + N equals three times the codon count.",
        complexityRationale:
            "Each codon examines nine neighbors for the site count, a constant, and each codon pair has at most three differing positions, so at most six paths of length three, also constant. The whole computation is therefore linear in the number of codons, and the frames store one record per codon pair.",
        uses: [
            "Detecting positive selection in protein-coding genes across species",
            "Comparing viral and bacterial lineages during adaptation",
            "Filtering annotation errors, where Ka/Ks is implausibly high",
            "Scanning genomes for conserved coding regions",
        ],
        references: [
            "M. Nei and T. Gojobori, 'Simple methods for estimating the numbers of synonymous and nonsynonymous nucleotide substitutions', Molecular Biology and Evolution, 1986",
            "Z. Yang and R. Nielsen, 'Estimating synonymous and nonsynonymous substitution rates under realistic evolutionary models', Molecular Biology and Evolution, 2000",
            "L. D. Hurst, 'The Ka/Ks ratio: diagnosing the form of sequence evolution', Trends in Genetics, 2002",
            "M. Kimura, The Neutral Theory of Molecular Evolution, Cambridge University Press, 1983",
        ],
        workedExample:
            "For TTT (F) versus TTC (F): only the third position differs and the two codons encode the same amino acid, so the single path is one synonymous step, Sd = 1 and Nd = 0. For GGT (G) versus GAT (D): the middle position differs, the two paths both change that position, and the step is nonsynonymous, so Sd = 0 and Nd = 1. Summed over the two pairs Sd = 1 and Nd = 1; dividing by S and N gives Ks > 0 and Ka > 0.",
    },
};

export default module;
