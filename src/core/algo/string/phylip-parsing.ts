/**
 * phylip-parsing.ts - Parsing PHYLIP alignment files.
 *
 * PHYLIP starts with a header giving the number of taxa and the number of
 * sites, followed by one row per taxon. Names may be fixed at ten columns or
 * separated from the sequence by whitespace, and interleaved files continue
 * with sequence-only rows in the same taxon order. Rows are validated against
 * the declared site count.
 *
 *   Time:  O(total characters)
 *   Space: O(taxa * sites)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Taxon {
    name: string;
    sequence: string;
}

const SEQUENCE = /^[A-Za-z\-\.\?\*]+$/;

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

function grid(taxa: Taxon[], sites: number, active: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    if (taxa.length === 0) return [cell(0, 0, "PHYLIP", "idle")];
    taxa.forEach((taxon, row) => {
        for (let col = 0; col < Math.max(sites, taxon.sequence.length); col += 1) {
            const ch = taxon.sequence[col] ?? "-";
            const state: EntityState = row === active ? (col === taxon.sequence.length - 1 ? "active" : "comparing") : "visited";
            entities.push(cell(row, col, ch, state));
        }
    });
    return entities;
}

function gcContent(sequence: string): number {
    const bases = [...sequence.toUpperCase()].filter((c) => "ACGT".includes(c));
    if (bases.length === 0) return 0;
    const gc = bases.filter((c) => c === "G" || c === "C").length;
    return gc / bases.length;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { phylip?: string } | null) ?? {};
    const text = typeof task.phylip === "string" && task.phylip.length > 0
        ? task.phylip
        : ["4 10", "Alpha     ACGTACGTAC", "Beta000001ACGTACGTAA", "Gamma     ACGTTCGTAC", "Delta     ACGTACGTCC"].join("\n");

    const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
    const header = (lines[0] ?? "").trim().split(/\s+/);
    const ntaxa = Math.max(0, Number.parseInt(header[0] ?? "0", 10) || 0);
    const sites = Math.max(0, Number.parseInt(header[1] ?? "0", 10) || 0);
    const taxa: Taxon[] = [];
    let step = 0;
    let interleaved = 0;

    const frame = (entities: VisualEntity[], description: string, line: number, meta: Record<string, number | string | boolean>): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { taxa: taxa.length, sites, interleaved, ...meta },
    });

    yield frame([cell(0, 0, `${ntaxa} x ${sites}`, "idle")], `Header declares ${ntaxa} taxa and ${sites} sites.`, 0, { ntaxa });
    step += 1;

    let i = 1;
    while (taxa.length < ntaxa && i < lines.length) {
        const line = lines[i] ?? "";
        i += 1;
        yield frame(grid(taxa, sites, -1), `Taxon line ${taxa.length + 1}: split into a name and a sequence.`, 1, { line: line.trim() });
        step += 1;

        const match = line.match(/^(\S+)\s+(.+)$/);
        const rest = match ? (match[2] ?? "").replace(/\s+/g, "") : "";
        let name: string;
        let sequence: string;
        let method: number;
        if (match && SEQUENCE.test(rest)) {
            name = match[1] ?? "";
            sequence = rest;
            method = 3;
        } else {
            name = line.slice(0, 10).trim();
            sequence = line.slice(10).replace(/\s+/g, "");
            method = 2;
        }
        taxa.push({ name, sequence });
        yield frame(grid(taxa, sites, taxa.length - 1), `Name "${name}" via ${method === 2 ? "fixed ten-column field" : "whitespace split"}; sequence ${sequence}.`, method, { name, length: sequence.length });
        step += 1;
    }

    let order = 0;
    while (i < lines.length) {
        const sequence = (lines[i] ?? "").replace(/\s+/g, "");
        i += 1;
        if (sequence.length === 0 || taxa.length === 0) continue;
        const taxon = taxa[order % taxa.length];
        if (taxon) taxon.sequence += sequence;
        interleaved += 1;
        yield frame(grid(taxa, sites, order % taxa.length), `Continuation row ${interleaved} appended to ${taxon?.name ?? "?"}.`, 4, { row: interleaved });
        step += 1;
        order += 1;
    }
    if (interleaved === 0) {
        yield frame(grid(taxa, sites, -1), "No continuation rows were present, so this is a sequential file.", 4, {});
        step += 1;
    }

    for (const taxon of taxa) {
        const stripped = taxon.sequence.replace(/[\-\.\?]/g, "");
        yield frame(grid(taxa, sites, taxa.indexOf(taxon)), `Strip gaps and ambiguous symbols from ${taxon.name}: ${stripped.length} bases remain.`, 5, { name: taxon.name, stripped: stripped.length });
        step += 1;
    }

    const wrong = taxa.filter((t) => t.sequence.length !== sites);
    yield frame(
        grid(taxa, sites, -1),
        wrong.length === 0 ? `Every sequence has exactly ${sites} sites.` : `Mismatched site counts: ${wrong.map((t) => `${t.name}=${t.sequence.length}`).join(", ")}.`,
        6,
        { valid: wrong.length === 0, mismatched: wrong.length },
    );
    step += 1;

    const average = taxa.length === 0 ? 0 : taxa.reduce((sum, t) => sum + gcContent(t.sequence), 0) / taxa.length;
    yield frame(grid(taxa, sites, -1), `Done: ${taxa.length} taxa over ${sites} sites, average GC ${(average * 100).toFixed(1)}%.`, 7, { gc: average, valid: wrong.length === 0, mismatched: wrong.length });
}

const module: AlgorithmModule = {
    id: "phylip-parsing",
    name: "PHYLIP Parsing",
    category: "string",
    complexity: { time: "O(total characters)", space: "O(taxa * sites)" },
    defaultInput: { phylip: ["4 10", "Alpha     ACGTACGTAC", "Beta000001ACGTACGTAA", "Gamma     ACGTTCGTAC", "Delta     ACGTACGTCC"].join("\n") },
    visualType: "grid",
    run,
    pseudocode: [
        "read the header line for the number of taxa and sites",
        "for each taxon, split the line into a name and a sequence",
        "use the first ten columns when the name field is fixed width",
        "otherwise split the name from the sequence at the first whitespace run",
        "append continuation rows in the same taxon order for interleaved files",
        "strip spaces and gap characters before counting",
        "check that every sequence has the declared number of sites",
        "report the taxa, site count, and average GC content",
    ],
    education: {
        intuition:
            "PHYLIP is one of the oldest alignment formats, so it carries two conventions at once: a fixed ten-column name field from its punched-card origins and a whitespace-separated relaxed form. The header declares the dimensions, which lets the parser decide when the first block ends and continuation rows begin.",
        invariants: [
            "The number of stored taxa never exceeds the declared count.",
            "Sequence characters are appended in file order for each taxon.",
            "Every reported site count refers to the header's declared width.",
        ],
        correctness:
            "The parser reads exactly ntaxa first rows, extracting each name either from the first ten columns or from the first whitespace-delimited token. The choice is safe because a strict line's sequence begins at column eleven, which the whitespace rule also reproduces when the name is shorter than ten characters. Remaining rows are continuation rows assigned cyclically to the taxa, which is exactly the interleaved convention. Validation then compares each accumulated length with the declared site count.",
        complexityRationale:
            "Each character is read once and appended to one taxon string, so time is linear in the input size. The stored alignment has one character per taxon per site, giving space proportional to taxa times sites.",
        uses: [
            "Reading legacy alignments from phylogenetics packages",
            "Interoperating with tools that still emit PHYLIP",
            "Teaching fixed-width and interleaved text formats",
        ],
        references: [
            "Felsenstein, J. PHYLIP: Phylogeny Inference Package, documentation",
            "Felsenstein, J. Inferring Phylogenies, Sinauer Associates, 2004",
            "Retief, J. Phylogenetic analysis using PHYLIP, Methods in Molecular Biology, 2000",
        ],
        workedExample:
            "For the default file, Alpha reads ACGTACGTAC and Delta reads ACGTACGTCC, each ten sites. Alpha has five G or C bases out of ten, Beta has four, Gamma five, and Delta six, so the average GC content is 0.5, reported as 50.0%.",
    },
};

export default module;
