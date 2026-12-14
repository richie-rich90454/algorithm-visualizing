/**
 * fastq-parsing.ts - FASTQ Record Parsing.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * FASTQ stores sequencing reads as four lines per record: an @ header, the
 * nucleotide sequence, a + separator (optionally repeating the header), and a
 * quality string with one character per base. Parsing groups the lines into
 * records, checks the separator and the quality length, and computes the GC
 * fraction of each accepted read.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) over the characters of the input
 *   Space: O(r) for r parsed records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each grid row is one record with header, sequence, separator, quality, and status.
 *   - The field being read is YELLOW (comparing).
 *   - A valid record turns GREEN (sorted); a bad one turns RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A record is valid only when the separator starts with + and the quality
 *     string has exactly the same length as the sequence.
 *   - Lines are consumed four at a time from a header.
 *   - GC content is reported for every record, valid or not.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface FastqRecord {
    header: string;
    sequence: string;
    separator: string;
    quality: string;
    valid: boolean;
    gc: number;
}

function gcContent(sequence: string): number {
    if (sequence.length === 0) return 0;
    let gc = 0;
    for (const base of sequence.toUpperCase()) if (base === "G" || base === "C") gc += 1;
    return gc / sequence.length;
}

function cell(id: string, label: string, row: number, col: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "cell" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

const DEFAULT_TEXT = ["@read1", "ACGTACGT", "+", "IIIIIIII", "@read2", "GGGCCC", "+", "!!!!!!"].join("\n");

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : DEFAULT_TEXT;
    const lines = text.split(/\r?\n/).filter((line) => line.length > 0);

    const records: FastqRecord[] = [];
    let current: Partial<FastqRecord> = {};
    let index = 0;
    let activeField = -1;
    let step = 0;

    const frame = (line: number, description: string): VisualFrame => {
        const entities: VisualEntity[] = [];
        records.forEach((record, row) => {
            const fields: Array<[string, string]> = [
                ["header", record.header],
                ["sequence", record.sequence],
                ["separator", record.separator],
                ["quality", record.quality],
                ["status", record.valid ? "valid" : "invalid"],
            ];
            fields.forEach(([name, value], col) => {
                const state: EntityState = col === 4 ? (record.valid ? "sorted" : "error") : "idle";
                entities.push(cell(`rec-${row}-${col}`, `${name}: ${value}`, row, col, state));
            });
        });
        if (Object.keys(current).length > 0) {
            const row = records.length;
            const fields: Array<[string, string]> = [
                ["header", current.header ?? ""],
                ["sequence", current.sequence ?? ""],
                ["separator", current.separator ?? ""],
                ["quality", current.quality ?? ""],
                ["status", current.valid === undefined ? "pending" : current.valid ? "valid" : "invalid"],
            ];
            fields.forEach(([name, value], col) => {
                entities.push(
                    cell(
                        `pending-${col}`,
                        `${name}: ${value}`,
                        row,
                        col,
                        col === activeField ? "comparing" : "active",
                    ),
                );
            });
        }
        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                records: records.map((record) => ({
                    header: record.header,
                    sequence: record.sequence,
                    quality: record.quality,
                    valid: record.valid,
                    gc: record.gc,
                })),
                count: records.length,
                validCount: records.filter((record) => record.valid).length,
                lineCount: lines.length,
            },
        };
        step += 1;
        return result;
    };

    yield frame(0, `Split the input into ${lines.length} non-empty lines.`);

    while (index < lines.length) {
        const headerLine = lines[index] as string;
        if (!headerLine.startsWith("@")) {
            yield frame(1, `Line ${index + 1} does not start with @; skip it.`);
            index += 1;
            continue;
        }

        activeField = 0;
        yield frame(1, `Record ${records.length + 1} starts at line ${index + 1}.`);
        current = { header: headerLine.slice(1) };
        index += 1;
        yield frame(2, `Header: ${current.header}`);

        activeField = 1;
        const sequence = lines[index] ?? "";
        current.sequence = sequence;
        index += 1;
        yield frame(3, `Sequence: ${sequence}`);

        activeField = 2;
        const separator = lines[index] ?? "";
        current.separator = separator;
        index += 1;
        yield frame(4, `Separator: ${separator}`);

        activeField = 3;
        const quality = lines[index] ?? "";
        current.quality = quality;
        index += 1;
        yield frame(5, `Quality: ${quality}`);

        activeField = 4;
        const valid = separator.startsWith("+") && quality.length === sequence.length;
        yield frame(
            6,
            valid
                ? `Separator and quality length agree for read ${records.length + 1}.`
                : `Read ${records.length + 1} is malformed: separator or quality length is wrong.`,
        );

        current.valid = valid;
        current.gc = gcContent(sequence);
        records.push(current as FastqRecord);
        yield frame(7, valid ? `Accept record ${records.length}.` : `Mark record ${records.length} invalid.`);
        current = {};
        activeField = -1;
    }

    yield frame(8, `Done: ${records.length} record(s), ${records.filter((record) => record.valid).length} valid.`);
}

const module: AlgorithmModule = {
    id: "fastq-parsing",
    name: "FASTQ Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(r)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "grid",
    run,
    pseudocode: [
        "split the input into non-empty lines",
        "while a line begins with @, start a new record",
        "read the header after @",
        "read the sequence line",
        "read the + separator line",
        "read the quality line",
        "check the separator and that quality length equals sequence length",
        "accept the record or mark it invalid",
        "done: report every record",
    ],
    education: {
        intuition:
            "A FASTQ file is a flat text format with a rigid four-line rhythm. The header names the read, the sequence gives the bases, the separator closes the sequence, and the quality string scores each base. Because the quality must align one-to-one with the bases, a length mismatch is the simplest signal that a record is corrupt.",
        invariants: [
            "Every record consumes exactly four lines when well formed.",
            "A valid record has a separator starting with + and quality length equal to sequence length.",
            "GC content lies in [0, 1] and is zero for an empty sequence.",
        ],
        correctness:
            "The parser reads a header, then the next three lines, so the fields always come from the same record. The validity test is exactly the format contract: a + separator and matching quality length. Advancing four lines per record neither skips nor repeats input, so every record in a well-formed file is reported once.",
        complexityRationale:
            "Every character is visited a constant number of times for splitting, length checks, and GC counting, so time is linear. The records array stores one small object per record, giving linear space in the number of records.",
        uses: [
            "Preprocessing raw sequencing reads",
            "Quality-control checks on genomic pipelines",
            "Teaching line-oriented text formats",
        ],
        references: [
            "Cock et al., The Sanger FASTQ file format for sequences with quality scores, 2010",
            "Illumina, FASTQ Format Specification",
        ],
        workedExample:
            'For "@read1 / ACGTACGT / + / IIIIIIII", the separator is + and the quality has eight characters, so the record is valid and its GC content is 4/8 = 0.5. For "@read2 / GGGCCC / + / !!!", the quality has three characters against six bases, so the record is invalid.',
    },
};

export default module;
