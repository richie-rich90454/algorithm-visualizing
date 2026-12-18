/**
 * spliced-alignment.ts - Spliced Alignment of mRNA to Genomic DNA
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A mature mRNA is a genomic subsequence with introns removed. Spliced
 * alignment finds the best placement of the mRNA on the genome while allowing
 * introns that start at a GT donor and end at an AG acceptor:
 *
 *   E[i][j] = best score with mRNA[:i] aligned, ending at genomic base j-1
 *   I[i][j] = best score with mRNA[:i] aligned and an open intron that has
 *             consumed genomic bases up to j-1
 *
 *   extend exon:   E[i][j] <- E[i-1][j-1] + match or mismatch
 *   close intron:  E[i][j] <- I[i-1][j-1] + match or mismatch   (acceptor AG)
 *   extend intron: I[i][j] <- I[i][j-1] - intron cost
 *   open intron:   I[i][j+1] <- E[i][j] - donor cost            (donor GT)
 *
 * Leading and trailing genomic bases are free, so the answer is the best
 * E[m][j] over all genomic positions j.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * g)
 *   Space: O(m * g)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows alternate E and I for each mRNA prefix; columns are genomic bases.
 *   - The cell being written is YELLOW (comparing).
 *   - Its predecessor is BLUE (active); a donor or acceptor is PINK.
 *   - The best finishing exon cell is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Introns are only opened at GT and only closed at AG.
 *   - The intron state consumes genomic bases without consuming mRNA bases.
 *   - With no splice sites the algorithm reduces to a gapped exon alignment.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    genome?: string;
    mrna?: string;
}

const NEG = -1e9;
const MATCH = 2;
const MISMATCH = -1;
const DONOR_COST = 2;
const INTRON_COST = 1;

function fmt(value: number): string {
    return value <= NEG / 2 ? "-" : String(value);
}

/** Build the interleaved E and I matrices. */
function makeEntities(
    e: number[][],
    intron: number[][],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const cols = (e[0]?.length ?? 1) - 1;
    for (let i = 0; i < e.length; i += 1) {
        for (let j = 0; j <= cols; j += 1) {
            const ev = e[i]?.[j] ?? NEG;
            const iv = intron[i]?.[j] ?? NEG;
            entities.push({
                id: `e-${i}-${j}`,
                type: "cell",
                label: fmt(ev),
                value: ev <= NEG / 2 ? "-" : ev,
                state: states.get(`e-${i}-${j}`) ?? (ev <= NEG / 2 ? "unvisited" : "visited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2 * i, col: j, kind: "E" },
            });
            entities.push({
                id: `n-${i}-${j}`,
                type: "cell",
                label: fmt(iv),
                value: iv <= NEG / 2 ? "-" : iv,
                state: states.get(`n-${i}-${j}`) ?? (iv <= NEG / 2 ? "unvisited" : "visited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2 * i + 1, col: j, kind: "I" },
            });
        }
    }
    return entities;
}

/**
 * The spliced alignment generator.
 *
 * @param input `{ genome, mrna }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const genome = (task.genome ?? "ACGTGTAAAAGACGT").toUpperCase();
    const mrna = (task.mrna ?? "ACGTACGT").toUpperCase();
    const m = mrna.length;
    const g = genome.length;

    const e: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(g + 1).fill(NEG));
    const intron: number[][] = Array.from({ length: m + 1 }, () =>
        new Array<number>(g + 1).fill(NEG),
    );
    for (let j = 0; j <= g; j += 1) {
        e[0]![j] = 0;
    }

    let step = 0;
    const frame = (
        codeLine: number,
        description: string,
        marks: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(e, intron, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { mrnaLength: m, genomeLength: g, ...meta },
    });

    yield frame(
        0,
        `Spliced alignment of ${m} mRNA bases against ${g} genomic bases: E[0][j] = 0 and every other entry starts empty.`,
    );
    yield frame(
        1,
        "E[i][j] ends with an exon base at j-1; I[i][j] is inside an intron that has consumed genomic bases up to j-1.",
    );

    for (let j = 0; j <= g; j += 1) {
        yield frame(
            3,
            `Genomic column ${j}: process mRNA prefixes from 0 to ${m}; every predecessor lies in an earlier column.`,
            new Map(),
            { column: j },
        );
        for (let i = 0; i <= m; i += 1) {
            if (i > 0 && j > 0) {
                const sub = mrna[i - 1] === genome[j - 1] ? MATCH : MISMATCH;
                const fromE = e[i - 1]?.[j - 1] ?? NEG;
                if (fromE > NEG / 2) {
                    const candidate = fromE + sub;
                    if (candidate > (e[i]?.[j] ?? NEG)) {
                        e[i]![j] = candidate;
                    }
                    yield frame(
                        4,
                        `Extend exon: E[${i - 1}][${j - 1}] ${fromE} + ${sub} = ${candidate} (mRNA ${mrna[i - 1]} vs genome ${genome[j - 1]}).`,
                        new Map([
                            [`e-${i}-${j}`, "comparing"],
                            [`e-${i - 1}-${j - 1}`, "active"],
                        ]),
                        { i, j, candidate },
                    );
                }
                if (j >= 3 && genome[j - 3] === "A" && genome[j - 2] === "G") {
                    const fromI = intron[i - 1]?.[j - 1] ?? NEG;
                    if (fromI > NEG / 2) {
                        const candidate = fromI + sub;
                        if (candidate > (e[i]?.[j] ?? NEG)) {
                            e[i]![j] = candidate;
                        }
                        yield frame(
                            2,
                            `Close intron at acceptor AG before genomic base ${j - 1}: I[${i - 1}][${j - 1}] ${fromI} + ${sub} = ${candidate}.`,
                            new Map([
                                [`e-${i}-${j}`, "comparing"],
                                [`n-${i - 1}-${j - 1}`, "active"],
                            ]),
                            { i, j, acceptor: j - 1, candidate },
                        );
                    }
                }
            }

            if (j > 0) {
                const fromI = intron[i]?.[j - 1] ?? NEG;
                if (fromI > NEG / 2) {
                    const candidate = fromI - INTRON_COST;
                    if (candidate > (intron[i]?.[j] ?? NEG)) {
                        intron[i]![j] = candidate;
                    }
                    yield frame(
                        5,
                        `Extend intron: I[${i}][${j - 1}] ${fromI} - ${INTRON_COST} = ${candidate}, skipping genomic base ${genome[j - 1]}.`,
                        new Map([
                            [`n-${i}-${j}`, "comparing"],
                            [`n-${i}-${j - 1}`, "active"],
                        ]),
                        { i, j, candidate },
                    );
                }
            }

            if (i > 0 && j + 1 < g && genome[j] === "G" && genome[j + 1] === "T") {
                const fromE = e[i]?.[j] ?? NEG;
                if (fromE > NEG / 2) {
                    const candidate = fromE - DONOR_COST - INTRON_COST;
                    if (candidate > (intron[i]?.[j + 1] ?? NEG)) {
                        intron[i]![j + 1] = candidate;
                    }
                    yield frame(
                        6,
                        `Open intron at donor GT ${j}${j + 1}: E[${i}][${j}] ${fromE} - ${DONOR_COST} - ${INTRON_COST} = ${candidate}.`,
                        new Map([
                            [`n-${i}-${j + 1}`, "comparing"],
                            [`e-${i}-${j}`, "active"],
                        ]),
                        { i, j, donor: j, candidate },
                    );
                }
            }
        }
    }

    let best = NEG;
    let bestJ = 0;
    for (let j = 0; j <= g; j += 1) {
        const value = e[m]?.[j] ?? NEG;
        if (value > best) {
            best = value;
            bestJ = j;
        }
    }
    yield frame(
        7,
        m === 0
            ? "Answer: an empty mRNA scores 0."
            : `Answer: best spliced alignment score ${best}, finishing exon at genomic position ${bestJ - 1}.`,
        new Map([[`e-${m}-${bestJ}`, "sorted"]]),
        { score: best, finish: bestJ },
    );
}

const module: AlgorithmModule = {
    id: "spliced-alignment",
    name: "Spliced Alignment",
    category: "dynamic-programming",
    complexity: { time: "O(m·g)", space: "O(m·g)" },
    defaultInput: { genome: "ACGTGTAAAAGACGT", mrna: "ACGTACGT" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up E[0][j] <- 0 for every genomic start and I[i][j] <- -infinity elsewhere",
        "E[i][j] is the best score ending with an exon base at j-1; I[i][j] is the best score inside an intron",
        "close an intron at an acceptor AG: E[i][j] <- max(E[i][j], I[i-1][j-1] + match or mismatch)",
        "process genomic positions left to right and mRNA prefixes top to bottom so every predecessor is final",
        "extend an exon: E[i][j] <- max(E[i][j], E[i-1][j-1] + match or mismatch)",
        "extend an intron: I[i][j] <- max(I[i][j], I[i][j-1] - intron cost)",
        "open an intron at a donor GT: I[i][j+1] <- max(I[i][j+1], E[i][j] - donor cost - intron cost)",
        "answer <- max over j of E[m][j], allowing free leading and trailing genomic bases",
    ],
    education: {
        intuition:
            "A gene is transcribed into pre-mRNA and then spliced: introns are removed and exons are joined. Aligning the mature mRNA back to the genome therefore has to jump over introns instead of paying for them as ordinary gaps. The dynamic program keeps two states per position: an exon state, which consumes one mRNA base and one genomic base, and an intron state, which consumes genomic bases only. Introns may open only at the GT donor and close only at the AG acceptor, which is exactly the splice-site signal. Free leading and trailing genomic bases turn the alignment into a search for the best gene locus.",
        invariants: [
            "E[i][j] is the best score for mRNA[:i] with the last mRNA base aligned to genomic base j-1.",
            "I[i][j] is the best score for mRNA[:i] with an open intron that has consumed genomic bases through j-1.",
            "An intron is opened only after a GT and closed only before a base that follows an AG.",
            "Every exon consumes exactly one mRNA base, so the final row contains only fully aligned mRNAs.",
        ],
        correctness:
            "Any valid alignment is a sequence of exon bases with introns between them. Read it left to right: each exon base is either a direct diagonal extension or a return from an intron, and each intron is opened at a GT, extended base by base, and closed at an AG. The recurrence offers exactly those moves, and every move preserves the meaning of the state. Conversely every path in the table describes a legal alignment because the intron state never consumes mRNA and the splice checks guard its endpoints. By induction on the number of consumed bases each entry equals the best score of its state, so the maximum over the final exon row is the best spliced alignment.",
        complexityRationale:
            "The table has (m+1)*(g+1) entries for each of the two states, and each entry does constant work. Filling it column by column takes O(m*g) time. Storing both matrices takes O(m*g) space, and each rendered frame copies the visible portion once.",
        uses: [
            "Mapping expressed sequence tags and full-length cDNAs to a genome",
            "Validating gene models and exon-intron boundaries",
            "Discovering alternative splice forms",
            "A template for alignment with structured gap states",
        ],
        references: [
            "Gelfand, M. S., Mironov, A. A., and Pevzner, P. A., 'Gene recognition via spliced sequence alignment', PNAS 93(17), 1996",
            "Durbin, R., Eddy, S., Krogh, A., and Mitchison, G., Biological Sequence Analysis, Cambridge University Press, 1998",
            "Gusfield, D., Algorithms on Strings, Trees, and Sequences, Cambridge University Press, Chapter 13",
        ],
        workedExample:
            "For genome ACGTGTAAAAGACGT and mRNA ACGTACGT, the first four mRNA bases match the leading ACGT. The following GT opens an intron, the intron state skips AAAAG, and the AG closes it just before the final ACGT. The two exon blocks contribute eight matches, and the intron costs its donor penalty plus one per skipped base. Aligning without an intron would force mismatches in the middle, so the spliced path wins.",
    },
};

export default module;
