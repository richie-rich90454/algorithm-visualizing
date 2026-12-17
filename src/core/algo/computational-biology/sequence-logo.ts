/**
 * sequence-logo.ts – Sequence Logo from an Alignment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sequence logo summarizes a column of an alignment by conservation. For each
 * column the frequencies of A, C, G and T are estimated, the Shannon entropy
 * measures how mixed the column is, and the information content is the maximum
 * entropy (two bits for DNA) minus that entropy. Multiplying a base frequency
 * by the information content gives the base's letter height, so conserved
 * columns are tall and variable columns are short.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k · L) – k sequences of length L, one pass per column
 *   Space: O(L) – one summary per column
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per alignment column, with height equal to its information.
 *   - The consensus base labels the bar.
 *   - The column under study is YELLOW; finished columns are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Information lies in [0, 2] bits for DNA.
 *   - A perfectly conserved column carries exactly 2 bits.
 *   - A uniform column carries exactly 0 bits.
 *   - The four base heights of a column sum to its information content.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const BASES = ["A", "C", "G", "T"] as const;
const DEFAULT_ALIGNMENT = ["GATTACA", "GATTACA", "GACTACA", "GATTAAA"];

function makeBars(values: number[], labels: string[], current: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? "",
        value,
        state: (index < current
            ? "sorted"
            : index === current
              ? "comparing"
              : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: value,
        metadata: { index, information: value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { alignment?: string[] } | null) ?? {};
    const raw = task.alignment ?? DEFAULT_ALIGNMENT;
    const alignment = raw.filter((row) => typeof row === "string");
    const k = alignment.length;
    const length = k === 0 ? 0 : Math.min(...alignment.map((row) => row.length));

    let step = 0;
    const information: number[] = new Array<number>(length).fill(0);
    const entropy: number[] = new Array<number>(length).fill(0);
    const consensus: string[] = new Array<string>(length).fill("-");
    const heights: number[][] = Array.from({ length }, () =>
        new Array<number>(BASES.length).fill(0),
    );

    const snap = (
        description: string,
        line: number,
        current: number,
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(information, consensus, current),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            sequences: k,
            columns: length,
            information: information.map((value) => Number(value.toFixed(6))),
            entropy: entropy.map((value) => Number(value.toFixed(6))),
            consensus: consensus.join(""),
            ...meta,
        },
    });

    yield snap(`Align ${k} sequences of length ${length}; the logo has one bar per column.`, 0, -1);

    if (length === 0) {
        yield snap("An empty alignment has no columns, so the logo is empty.", 7, 0, { peak: 0 });
        return;
    }

    yield snap(`Iterate over each column j from 0 to ${length - 1}.`, 1, -1);

    for (let column = 0; column < length; column += 1) {
        const columnCounts = new Array<number>(BASES.length).fill(0);
        for (let row = 0; row < k; row += 1) {
            const character = (alignment[row] as string)[column] as string;
            const baseIndex = BASES.indexOf(character as (typeof BASES)[number]);
            if (baseIndex >= 0) columnCounts[baseIndex] = (columnCounts[baseIndex] as number) + 1;
        }
        yield snap(
            `Counts at column ${column}: ${BASES.map((base, index) => `${base}=${columnCounts[index]}`).join(", ")}.`,
            2,
            column,
            { column, columnCounts },
        );

        const frequencies = columnCounts.map((count) => count / k);
        yield snap(
            `Frequencies at column ${column}: ${frequencies.map((value) => value.toFixed(3)).join(", ")}.`,
            3,
            column,
            { column, columnFrequencies: frequencies.map((value) => Number(value.toFixed(6))) },
        );

        let columnEntropy = 0;
        for (const frequency of frequencies) {
            if (frequency > 0) columnEntropy -= frequency * Math.log2(frequency);
        }
        entropy[column] = columnEntropy;
        yield snap(`Entropy at column ${column} is ${columnEntropy.toFixed(4)} bits.`, 4, column, {
            column,
            columnEntropy: Number(columnEntropy.toFixed(6)),
        });

        const info = Math.log2(BASES.length) - columnEntropy;
        information[column] = Math.max(0, info);
        yield snap(
            `Information at column ${column}: 2 − ${columnEntropy.toFixed(4)} = ${info.toFixed(4)} bits.`,
            5,
            column,
            {
                column,
                columnInformation: Number(info.toFixed(6)),
            },
        );

        heights[column] = frequencies.map((frequency) => frequency * info);
        let bestIndex = 0;
        for (let index = 1; index < BASES.length; index += 1) {
            if ((columnCounts[index] as number) > (columnCounts[bestIndex] as number))
                bestIndex = index;
        }
        consensus[column] = BASES[bestIndex] as string;
        if (column === 0) {
            yield snap(
                `Letter heights at column ${column}: ${BASES.map((base, index) => `${base}=${(heights[column] as number[])[index]?.toFixed(3)}`).join(", ")}; consensus ${consensus[column]}.`,
                6,
                column,
                { column, consensusBase: consensus[column] as string },
            );
        }
    }

    const peak = Math.max(...information);
    yield snap(
        `Done: consensus ${consensus.join("")}, tallest column ${peak.toFixed(4)} bits at position ${information.indexOf(peak)}.`,
        7,
        length,
        { peak: Number(peak.toFixed(6)), consensus: consensus.join("") },
    );
}

const module: AlgorithmModule = {
    id: "sequence-logo",
    name: "Sequence Logo",
    category: "computational-biology",
    complexity: { time: "O(k·L)", space: "O(L)" },
    defaultInput: { alignment: DEFAULT_ALIGNMENT },
    visualType: "array",
    run,
    pseudocode: [
        "read alignment of k sequences, each of length L",
        "for each column j from 0 to L − 1",
        "count c[b] for each base b in {A, C, G, T}",
        "p(b) ← c[b] / k",
        "H(j) ← −Σ p(b) · log2 p(b)",
        "information(j) ← log2(4) − H(j)",
        "height(b, j) ← p(b) · information(j)",
        "done: draw the logo; taller letters mark conserved columns",
    ],
    education: {
        intuition:
            "An alignment column that is always A tells us something strong about the family; a column that is a quarter each of A, C, G and T tells us nothing. Entropy captures that uncertainty, and information content is how much entropy the column removes from the uniform maximum of two bits. A logo stacks each base with height proportional to its frequency times the column's information, so the total height of a column is exactly its information and the tallest letter is the consensus.",
        invariants: [
            "Frequencies at every column sum to one.",
            "Information content lies between zero and two bits for DNA.",
            "The four letter heights of a column sum to that column's information content.",
        ],
        correctness:
            "Shannon entropy H = -sum p log2 p is maximized at the uniform distribution and is zero for a point mass, so 2 - H correctly measures conservation on the two-bit DNA alphabet. Scaling each frequency by the information content keeps the relative proportions of the bases while making the column's total height equal to the information. The consensus is the maximum-frequency base, which is the tallest letter whenever the information is positive.",
        complexityRationale:
            "Each column touches k characters once and then performs a constant amount of work over four bases. There are L columns, so the time is O(kL). Only one summary per column is retained, giving O(L) space.",
        uses: [
            "Displaying transcription factor binding preferences",
            "Summarizing splice sites and regulatory motifs",
            "Checking alignment quality in multiple sequence alignment",
            "Teaching information theory with a biological picture",
        ],
        references: [
            "T. D. Schneider and R. M. Stephens, Sequence logos: a new way to display consensus sequences, Nucleic Acids Research 18 (1990)",
            "C. E. Shannon, A mathematical theory of communication, Bell System Technical Journal (1948)",
        ],
        workedExample:
            "For the column A, A, C, A the frequencies are 0.75, 0.25 for A and C. The entropy is 0.75 log2(1/0.75) + 0.25 log2(1/0.25) ≈ 0.811 bits, so the information is 2 − 0.811 = 1.189 bits. The A height is 0.75 × 1.189 ≈ 0.892 and the C height is 0.25 × 1.189 ≈ 0.297, summing to the column's 1.189 bits.",
    },
};

export default module;
