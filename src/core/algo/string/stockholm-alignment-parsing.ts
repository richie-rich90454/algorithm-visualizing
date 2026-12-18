/**
 * stockholm-alignment-parsing.ts - Parsing Stockholm alignment files.
 *
 * Stockholm is a line-oriented format for multiple sequence alignments. A
 * sequence line holds a name and an aligned row, #=GC lines hold per-column
 * annotations, and other # lines are comments or metadata. Rows may be
 * interleaved, so a name can appear several times and its pieces are
 * concatenated. The file ends with // and short rows are padded with gaps.
 *
 *   Time:  O(total characters)
 *   Space: O(alignment)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Row {
    name: string;
    sequence: string;
    annotation: boolean;
}

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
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

function grid(rows: Row[], length: number, activeRow: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    if (rows.length === 0) return [cell(0, 0, "empty", "idle")];
    rows.forEach((row, r) => {
        for (let c = 0; c < length; c += 1) {
            const ch = row.sequence[c] ?? "-";
            const state: EntityState =
                r === activeRow
                    ? c === row.sequence.length - 1
                        ? "active"
                        : "comparing"
                    : row.annotation
                      ? "highlight"
                      : "visited";
            entities.push(cell(r, c, ch, state));
        }
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { stockholm?: string } | null) ?? {};
    const text =
        typeof task.stockholm === "string" && task.stockholm.length > 0
            ? task.stockholm
            : [
                  "# STOCKHOLM 1.0",
                  "#=GF ID demo",
                  "seq1  ACGT-",
                  "seq2  AC-T",
                  "#=GC SS_cons  <<.<>",
                  "//",
              ].join("\n");

    const lines = text.split(/\r?\n/);
    const rows: Row[] = [];
    const byName = new Map<string, Row>();
    const annotations: string[] = [];
    let length = 0;
    let step = 0;

    const frame = (
        entities: VisualEntity[],
        description: string,
        line: number,
        activeRow: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            sequences: rows.filter((r) => !r.annotation).length,
            annotations: annotations.length,
            length,
            ...meta,
        },
    });

    yield frame(
        [cell(0, 0, "STOCKHOLM", "idle")],
        "Read the magic header # STOCKHOLM 1.0.",
        0,
        -1,
        {},
    );
    step += 1;

    for (const line of lines) {
        if (line.trim().length === 0) continue;
        if (line.startsWith("#") && !line.startsWith("#=GC")) {
            if (line.startsWith("#=GF")) annotations.push(line.slice(4).trim());
            yield frame(
                grid(rows, Math.max(length, 1), -1),
                `Comment or metadata line: ${line}.`,
                1,
                -1,
                { comment: line },
            );
            step += 1;
            continue;
        }
        if (line.startsWith("#=GC")) {
            const rest = line.slice(4).trim();
            const space = rest.search(/\s/);
            const name = space < 0 ? rest : rest.slice(0, space);
            const sequence = space < 0 ? "" : rest.slice(space).trim();
            const row: Row = { name, sequence, annotation: true };
            byName.set(name, row);
            rows.push(row);
            annotations.push(name);
            length = Math.max(length, sequence.length);
            yield frame(
                grid(rows, length, rows.length - 1),
                `Per-column annotation ${name}: ${sequence}.`,
                4,
                rows.length - 1,
                { annotation: name },
            );
            step += 1;
            continue;
        }
        if (line.startsWith("//")) {
            yield frame(grid(rows, length, -1), "Terminator // reached; stop reading.", 6, -1, {
                done: true,
            });
            step += 1;
            break;
        }

        const parts = line.trim().split(/\s+/);
        const name = parts[0] ?? "";
        const sequence = parts.slice(1).join("");
        yield frame(
            grid(rows, Math.max(length, 1), -1),
            `Split "${line.trim()}" into name ${name} and row ${sequence}.`,
            2,
            -1,
            { name, rowLength: sequence.length },
        );
        step += 1;

        const existing = byName.get(name);
        if (existing) {
            existing.sequence += sequence;
        } else {
            const row: Row = { name, sequence, annotation: false };
            byName.set(name, row);
            rows.push(row);
        }
        length = Math.max(length, ...rows.map((r) => r.sequence.length));
        yield frame(
            grid(
                rows,
                length,
                rows.findIndex((r) => r.name === name),
            ),
            `Append to ${name}; alignment length is now ${length}.`,
            3,
            rows.findIndex((r) => r.name === name),
            { name },
        );
        step += 1;
    }

    let padded = false;
    for (const row of rows) {
        if (row.sequence.length < length) {
            row.sequence = row.sequence.padEnd(length, "-");
            padded = true;
        }
    }
    yield frame(
        grid(rows, length, -1),
        padded
            ? `Pad short rows with gaps to length ${length}.`
            : "Every row already has the full alignment length.",
        5,
        -1,
        { padded },
    );
    step += 1;

    yield frame(
        grid(rows, length, -1),
        `Done: ${rows.length} rows over ${length} columns.`,
        6,
        -1,
        { rows: rows.length },
    );
}

const module: AlgorithmModule = {
    id: "stockholm-alignment-parsing",
    name: "Stockholm Alignment Parsing",
    category: "string",
    complexity: { time: "O(total characters)", space: "O(alignment)" },
    defaultInput: {
        stockholm: [
            "# STOCKHOLM 1.0",
            "#=GF ID demo",
            "seq1  ACGT-",
            "seq2  AC-T",
            "#=GC SS_cons  <<.<>",
            "//",
        ].join("\n"),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the magic header # STOCKHOLM 1.0",
        "for each line, skip comments beginning with #",
        "split a sequence line into a name and an aligned row",
        "append the row to that name because rows may be interleaved",
        "collect #=GC annotation rows separately",
        "pad short rows so every sequence has the alignment length",
        "stop at // and report sequences, length, and annotation count",
    ],
    education: {
        intuition:
            "A Stockholm file describes a multiple alignment as text: names on the left, aligned residues on the right, and annotation rows that annotate columns. Because long alignments are often wrapped, the same name can appear on several lines, so the parser concatenates pieces by name and remembers the longest row seen.",
        invariants: [
            "All rows of the final alignment have the same length after padding.",
            "The order of first appearance of a name is preserved.",
            "Annotation rows are stored separately from sequence rows.",
        ],
        correctness:
            "Each sequence line contributes its row to the entry keyed by its name, so interleaved pieces concatenate in file order. The alignment length is the maximum row length, and padding with gaps makes every row that long without changing existing columns. Since annotation rows use the same keying, the final structure contains exactly the information in the file.",
        complexityRationale:
            "Every character is read once and appended to at most one row, so the total work is linear in the file size. The stored alignment is proportional to the number of rows times the alignment length.",
        uses: [
            "Reading RNA family alignments from Rfam",
            "Handling alignments produced by HMMER and Infernal",
            "Converting alignment formats in bioinformatics pipelines",
        ],
        references: [
            "Stockholm format specification, Sonnhammer, E., Eddy, S., and Durbin, R.",
            "Finn, R. et al. Rfam: annotations for noncoding RNA families, Nucleic Acids Research, 2014",
            "Eddy, S. Accelerated Profile HMM Searches, PLoS Computational Biology, 2011",
        ],
        workedExample:
            "seq1 ACGT- has length 5 and seq2 AC-T has length 4, so the alignment length is 5 and seq2 becomes AC-T-. The SS_cons row <<.<> adds a per-column annotation of the same length.",
    },
};

export default module;
