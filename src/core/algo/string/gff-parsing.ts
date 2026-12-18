/**
 * gff-parsing.ts - Parsing GFF3 feature lines.
 *
 * GFF3 stores genomic features as nine tab-separated columns: sequence id,
 * source, feature type, start, end, score, strand, phase, and attributes. The
 * attributes column is itself a semicolon-separated list of key=value pairs,
 * where a value may be a comma-separated list. Directives start with ## and
 * comments with a single #.
 *
 *   Time:  O(total characters)
 *   Space: O(features)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Feature {
    fields: string[];
    attributes: Record<string, string[]>;
    valid: boolean;
}

const COLUMNS = [
    "seqid",
    "source",
    "type",
    "start",
    "end",
    "score",
    "strand",
    "phase",
    "attributes",
];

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

function grid(features: Feature[], current: number, revealed: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    COLUMNS.forEach((name, col) => entities.push(cell(0, col, name, "sorted")));
    features.forEach((feature, row) => {
        feature.fields.slice(0, COLUMNS.length).forEach((value, col) => {
            let state: EntityState = "idle";
            if (row === current)
                state = col < revealed ? "sorted" : col === revealed ? "active" : "unvisited";
            else if (row < current) state = "visited";
            if (row === current && !feature.valid) state = "error";
            entities.push(cell(row + 1, col, value, state));
        });
    });
    if (features.length === 0) entities.push(cell(1, 0, "no features", "idle"));
    return entities;
}

function splitAttributes(text: string): Record<string, string[]> {
    const attributes: Record<string, string[]> = {};
    for (const part of text.split(";")) {
        const trimmed = part.trim();
        if (trimmed.length === 0) continue;
        const eq = trimmed.indexOf("=");
        const key = eq < 0 ? trimmed : trimmed.slice(0, eq);
        const value = eq < 0 ? "" : trimmed.slice(eq + 1);
        attributes[key] = value.split(",").filter((v) => v.length > 0);
    }
    return attributes;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { gff?: string } | null) ?? {};
    const text =
        typeof task.gff === "string" && task.gff.length > 0
            ? task.gff
            : [
                  "##gff-version 3",
                  "chr1\tdemo\tgene\t100\t500\t.\t+\t.\tID=g1;Name=Gene1",
                  "chr1\tdemo\texon\t120\t300\t5.0\t+\t0\tID=e1;Parent=g1",
                  "chr1\tdemo\texon\t350\t480\t3.0\t+\t2\tID=e2;Parent=g1",
              ].join("\n");

    const features: Feature[] = [];
    let step = 0;
    let directives = 0;

    const frame = (
        entities: VisualEntity[],
        description: string,
        line: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { features: features.length, directives, ...meta },
    });

    yield frame(
        [cell(0, 0, "GFF3", "idle")],
        "Read lines and skip directives and comments.",
        0,
        {},
    );
    step += 1;

    for (const line of text.split(/\r?\n/)) {
        if (line.trim().length === 0) continue;
        if (line.startsWith("#")) {
            directives += 1;
            yield frame(grid(features, -1, -1), `Skip directive or comment: ${line}.`, 0, { line });
            step += 1;
            continue;
        }

        const fields = line.split("\t");
        const attributes = splitAttributes(fields[8] ?? "");
        const start = Number(fields[3] ?? 0);
        const end = Number(fields[4] ?? 0);
        const strand = fields[6] ?? ".";
        const phase = fields[7] ?? ".";
        const valid =
            fields.length >= 9 &&
            Number.isFinite(start) &&
            Number.isFinite(end) &&
            start <= end &&
            ["+", "-", "."].includes(strand) &&
            ["0", "1", "2", "."].includes(phase);
        features.push({ fields, attributes, valid });
        const row = features.length - 1;

        yield frame(grid(features, row, 9), `Split the line into ${fields.length} columns.`, 1, {
            columns: fields.length,
        });
        step += 1;

        yield frame(
            grid(features, row, 5),
            `${fields[2] ?? "feature"} on ${fields[0] ?? "?"} from ${start} to ${end}.`,
            2,
            { type: fields[2] ?? "", start, end },
        );
        step += 1;

        yield frame(
            grid(features, row, 8),
            `Score ${fields[5] ?? "."}, strand ${strand}, phase ${phase}.`,
            3,
            { score: fields[5] ?? ".", strand, phase },
        );
        step += 1;

        yield frame(
            grid(features, row, 9),
            `Attributes: ${Object.keys(attributes).join(", ") || "none"}.`,
            4,
            { keys: Object.keys(attributes).join(",") },
        );
        step += 1;

        const multi = Object.entries(attributes).filter(([, values]) => values.length > 1);
        yield frame(
            grid(features, row, 9),
            multi.length === 0
                ? "No attribute has multiple values."
                : `Multi-valued: ${multi.map(([k, v]) => `${k}=${v.join("|")}`).join(", ")}.`,
            5,
            { multi: multi.length },
        );
        step += 1;

        yield frame(
            grid(features, row, 9),
            valid
                ? "The coordinates, strand, and phase are valid."
                : "The feature failed validation and is marked with an error state.",
            6,
            { valid },
        );
        step += 1;
    }

    const span = features.reduce((sum, f) => {
        const start = Number(f.fields[3]);
        const end = Number(f.fields[4]);
        return (
            sum +
            (Number.isFinite(start) && Number.isFinite(end) && end >= start ? end - start + 1 : 0)
        );
    }, 0);
    const types = new Map<string, number>();
    for (const feature of features)
        types.set(feature.fields[2] ?? "", (types.get(feature.fields[2] ?? "") ?? 0) + 1);
    yield frame(
        grid(features, -1, -1),
        `Accumulated ${features.length} features covering ${span} bases.`,
        7,
        { span, types: [...types.keys()].join(",") },
    );
    step += 1;

    const attributeKeys = new Set<string>();
    for (const feature of features)
        for (const key of Object.keys(feature.attributes)) attributeKeys.add(key);
    yield frame(
        grid(features, -1, -1),
        `Done: attribute keys are ${[...attributeKeys].join(", ") || "none"}.`,
        8,
        {
            attributeKeys: [...attributeKeys].join(","),
            invalid: features.filter((f) => !f.valid).length,
            span,
        },
    );
}

const module: AlgorithmModule = {
    id: "gff-parsing",
    name: "GFF3 Parsing",
    category: "string",
    complexity: { time: "O(total characters)", space: "O(features)" },
    defaultInput: {
        gff: [
            "##gff-version 3",
            "chr1\tdemo\tgene\t100\t500\t.\t+\t.\tID=g1;Name=Gene1",
            "chr1\tdemo\texon\t120\t300\t5.0\t+\t0\tID=e1;Parent=g1",
            "chr1\tdemo\texon\t350\t480\t3.0\t+\t2\tID=e2;Parent=g1",
        ].join("\n"),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read lines and skip directives and comments",
        "split each feature line into nine tab-separated columns",
        "read seqid, source, type, and the 1-based start and end",
        "read score, strand, and phase",
        "split attributes on semicolons into key=value pairs",
        "split comma-separated values for multi-valued attributes",
        "validate that start is at most end and the strand and phase are legal",
        "accumulate feature counts by type and the covered span",
        "report the features and the attribute table",
    ],
    education: {
        intuition:
            "GFF3 is a table where the last column is a tiny key-value language. The first eight columns describe a feature's location and shape, while the attributes column links features together with IDs and parents. Parsing means splitting at two levels: tabs for columns, then semicolons and commas for the attribute tree.",
        invariants: [
            "Every accepted feature has the nine required columns.",
            "Coordinates are 1-based and start is never greater than end for a valid feature.",
            "Attribute values are always stored as arrays, even when they hold one item.",
        ],
        correctness:
            "Splitting on tabs preserves empty fields, so column positions remain correct even when a score or phase is a dot. The attribute parser splits on semicolons and then on the first equals sign, which keeps values that contain further equals signs intact; comma splitting produces the multi-value arrays. Validation checks exactly the constraints stated by the format, so a feature is marked valid only when its coordinates and enumerated fields are legal.",
        complexityRationale:
            "Each character belongs to one column or attribute token and is scanned a constant number of times, so time is linear in the file size. The parsed features retain their fields and attribute maps, giving space linear in the number of features and attributes.",
        uses: [
            "Loading genome annotations into browsers and analysis tools",
            "Building gene models from nested gene, transcript, and exon features",
            "Converting between GFF3 and GTF representations",
        ],
        references: [
            "The Sequence Ontology Project, GFF3 Specification",
            "Stein, L. GFF3 format documentation, Generic Model Organism Project",
            "Eilbeck, K. et al. The Sequence Ontology, Genome Biology, 2005",
        ],
        workedExample:
            "For chr1 demo exon 120 300 5.0 + 0 ID=e1;Parent=g1: the type is exon, the span is 181 bases, the strand is +, and the attributes are ID -> [e1] and Parent -> [g1]. The second exon 350 to 480 adds another 131 bases, so the two exons cover 312 bases, while the gene feature spans 401.",
    },
};

export default module;
