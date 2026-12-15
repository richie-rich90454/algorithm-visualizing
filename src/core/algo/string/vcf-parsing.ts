/**
 * vcf-parsing.ts - Parsing Variant Call Format records.
 *
 * VCF is a tab-separated text format for genetic variants. Metadata lines
 * start with ##, the column header starts with a single #, and each data line
 * has CHROM, POS, ID, REF, ALT, QUAL, FILTER, INFO, and optional FORMAT and
 * sample columns. The INFO field packs annotations as key=value pairs separated
 * by semicolons.
 *
 *   Time:  O(total characters)
 *   Space: O(records)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface RecordRow {
    fields: string[];
    info: Record<string, string>;
    alt: string[];
    classes: string[];
}

const COLUMNS = ["CHROM", "POS", "ID", "REF", "ALT", "QUAL", "FILTER", "INFO"];

function classify(ref: string, alt: string): string {
    if (alt === "." || alt === ref || alt.length === 0) return "none";
    if (ref.length === alt.length) return ref.length === 1 ? "SNP" : "MNP";
    if (alt.length > ref.length && alt.startsWith(ref)) return "insertion";
    if (ref.length > alt.length && ref.startsWith(alt)) return "deletion";
    return "complex";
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

function grid(rows: RecordRow[], header: string[], current: number, revealed: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    COLUMNS.forEach((name, col) => {
        entities.push(cell(0, col, header[col] ?? name, "sorted"));
    });
    rows.forEach((record, row) => {
        record.fields.slice(0, COLUMNS.length).forEach((value, col) => {
            let state: EntityState = "idle";
            if (row === current) state = col < revealed ? "sorted" : col === revealed ? "active" : "unvisited";
            else if (row < current) state = "visited";
            entities.push(cell(row + 1, col, value, state));
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vcf?: string } | null) ?? {};
    const text = typeof task.vcf === "string" && task.vcf.length > 0
        ? task.vcf
        : [
            "##fileformat=VCFv4.2",
            "##source=demo",
            "#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO",
            "chr1\t100\trs1\tA\tG\t50\tPASS\tDP=10;AF=0.5",
            "chr2\t200\t.\tAT\tA\t40\tq10\tDP=8;AF=0.25",
            "chr3\t300\trs3\tG\tGA\t60\tPASS\tDP=12;AF=0.75",
        ].join("\n");

    const lines = text.split(/\r?\n/);
    const rows: RecordRow[] = [];
    const header: string[] = [...COLUMNS];
    let metadata = 0;
    let sawHeader = false;
    let step = 0;

    const frame = (entities: VisualEntity[], description: string, line: number, meta: Record<string, number | string | boolean>): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { records: rows.length, variants: rows.reduce((sum, r) => sum + r.alt.length, 0), ...meta },
    });

    yield frame([cell(0, 0, "VCF", "idle")], `VCF input has ${lines.length} lines; read them from top to bottom.`, 0, { metadata, header: sawHeader });
    step += 1;

    for (const line of lines) {
        if (line.trim().length === 0) continue;
        if (line.startsWith("##")) {
            metadata += 1;
            yield frame(grid(rows, header, -1, -1), `Metadata line ${metadata}: ${line.slice(2)}.`, 1, { metadata });
            step += 1;
            continue;
        }
        if (line.startsWith("#")) {
            sawHeader = true;
            const names = line.slice(1).split("\t");
            names.forEach((name, i) => { header[i] = name; });
            yield frame(grid(rows, header, -1, -1), `Column header: ${names.join(", ")}.`, 2, { columns: names.length });
            step += 1;
            continue;
        }

        const fields = line.split("\t");
        const info: Record<string, string> = {};
        for (const part of (fields[7] ?? "").split(";")) {
            if (part.length === 0) continue;
            const eq = part.indexOf("=");
            if (eq < 0) info[part] = "true";
            else info[part.slice(0, eq)] = part.slice(eq + 1);
        }
        const ref = fields[3] ?? "";
        const alt = (fields[4] ?? "").split(",").filter((a) => a.length > 0);
        const classes = alt.map((a) => classify(ref, a));
        rows.push({ fields, info, alt, classes });

        const row = rows.length - 1;
        yield frame(grid(rows, header, row, 8), `Record ${row + 1}: ${fields.slice(0, 8).join(" | ")}.`, 3, { chrom: fields[0] ?? "", pos: Number(fields[1] ?? 0) });
        step += 1;

        yield frame(grid(rows, header, row, 8), `INFO for record ${row + 1}: ${Object.entries(info).map(([k, v]) => `${k}=${v}`).join(", ") || "empty"}.`, 4, { infoKeys: Object.keys(info).join(",") });
        step += 1;

        yield frame(grid(rows, header, row, 8), `Alleles ${alt.join(", ")} against ${ref} classify as ${classes.join(", ") || "none"}.`, 5, { classes: classes.join(",") });
        step += 1;

        yield frame(grid(rows, header, row, 8), `Record ${row + 1} passes filter ${fields[6] ?? "."} with quality ${fields[5] ?? "."}.`, 6, { filter: fields[6] ?? ".", quality: fields[5] ?? "." });
        step += 1;
    }

    const counts = new Map<string, number>();
    for (const row of rows) for (const c of row.classes) counts.set(c, (counts.get(c) ?? 0) + 1);
    yield frame(
        grid(rows, header, -1, -1),
        `Done: ${rows.length} records and ${[...counts.values()].reduce((a, b) => a + b, 0)} alleles (${[...counts.entries()].map(([k, v]) => `${k}:${v}`).join(", ")}).`,
        7,
        { metadata, header: sawHeader, classes: [...counts.keys()].join(",") },
    );
}

const module: AlgorithmModule = {
    id: "vcf-parsing",
    name: "VCF Parsing",
    category: "string",
    complexity: { time: "O(total characters)", space: "O(records)" },
    defaultInput: {
        vcf: [
            "##fileformat=VCFv4.2",
            "##source=demo",
            "#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO",
            "chr1\t100\trs1\tA\tG\t50\tPASS\tDP=10;AF=0.5",
            "chr2\t200\t.\tAT\tA\t40\tq10\tDP=8;AF=0.25",
            "chr3\t300\trs3\tG\tGA\t60\tPASS\tDP=12;AF=0.75",
        ].join("\n"),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the file line by line",
        "skip metadata lines that start with two hashes",
        "read the column header line that starts with one hash",
        "split each data record into tab-separated fields",
        "split INFO into semicolon-separated key=value pairs",
        "classify each ALT allele as a SNP, insertion, deletion, or complex",
        "keep the FILTER status and quality of every record",
        "report the number of records and the variant classes",
    ],
    education: {
        intuition:
            "A VCF file is a table with a header and one row per variant. Most of the interesting structure hides inside two fields: ALT can hold several comma-separated alleles, and INFO is a miniature key=value database. Parsing is therefore a matter of splitting on the right delimiters and comparing REF with each ALT to name the kind of change.",
        invariants: [
            "Every data row has at least the eight mandatory columns.",
            "The number of ALT alleles equals the number of INFO allele frequencies in a well-formed row.",
            "A record's class depends only on its REF and ALT strings.",
        ],
        correctness:
            "Splitting the line on tabs recovers the columns in the order fixed by the specification. INFO entries are separated by semicolons and joined by the first equals sign, so keys containing further equals signs keep the rest as their value. The allele classification compares lengths and prefixes: equal lengths are substitutions, a longer ALT sharing the REF prefix is an insertion, and a shorter ALT that prefixes REF is a deletion. These cases are exhaustive, with everything else labeled complex.",
        complexityRationale:
            "Each character of the file is scanned a constant number of times by the splits, so the total work is linear in the input size. The parsed records retain their fields and INFO maps, which is linear in the number of records.",
        uses: [
            "Loading variants into genome browsers and pipelines",
            "Summarizing a cohort's variant classes before annotation",
            "Teaching tabular text formats with nested fields",
        ],
        references: [
            "Danecek, P. et al. The Variant Call Format and VCFtools, Bioinformatics, 2011",
            "VCF Specification, hts-specs, samtools organization",
            "Tan, A., Abecasis, G., and Kang, H. Unified representation of genetic variants, Bioinformatics, 2015",
        ],
        workedExample:
            "For chr2 200 . AT A 40 q10 DP=8;AF=0.25: the REF is AT and the ALT is A. Since A is shorter and prefixes AT, the allele is a deletion. The INFO map is DP -> 8 and AF -> 0.25, and the filter field is q10.",
    },
};

export default module;
