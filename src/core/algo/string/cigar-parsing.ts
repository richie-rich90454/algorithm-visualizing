/**
 * cigar-parsing.ts - Parsing a SAM CIGAR string.
 *
 * A CIGAR string describes how an aligned read relates to a reference as a
 * sequence of length-operation pairs, for example 10M2I3D5M. The operation
 * letters say what each run consumes: M, =, and X consume both sequences; I and
 * S consume the read only; D and N consume the reference only; H and P consume
 * neither. Summing the runs gives the read and reference spans.
 *
 *   Time:  O(n) for n characters
 *   Space: O(operations)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Op {
    length: number;
    op: string;
    query: number;
    reference: number;
}

function consumes(op: string): { query: boolean; reference: boolean } {
    if (op === "M" || op === "=" || op === "X") return { query: true, reference: true };
    if (op === "I" || op === "S") return { query: true, reference: false };
    if (op === "D" || op === "N") return { query: false, reference: true };
    return { query: false, reference: false };
}

function isOp(op: string): boolean {
    return "MIDNSHP=X".includes(op);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { cigar?: string } | null) ?? {};
    const cigar = typeof task.cigar === "string" && task.cigar.length > 0 ? task.cigar : "5H10M2I3D5M2S";
    const chars = makeCharacters(cigar);
    const ops: Op[] = [];
    let query = 0;
    let reference = 0;
    let step = 0;
    let i = 0;
    let error = "";

    const states = new Map<number, EntityState>();
    const frame = (description: string, line: number, active: [number, number] | null, meta: Record<string, number | string | boolean> = {}): VisualFrame => {
        const entities: VisualEntity[] = chars.map((entity) => {
            const index = Number(entity.metadata["index"]);
            let state: EntityState = states.get(index) ?? "idle";
            if (active !== null && index >= active[0] && index < active[1]) state = "comparing";
            return { ...entity, state };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: { querySpan: query, referenceSpan: reference, operations: ops.length, ...meta },
        };
    };

    yield frame("Start at read position 0 and reference position 0 with no operations.", 0, null);
    step += 1;

    while (i < cigar.length) {
        const digitStart = i;
        while (i < cigar.length && cigar[i] !== undefined && cigar[i]! >= "0" && cigar[i]! <= "9") i += 1;
        const digits = cigar.slice(digitStart, i);
        if (digits.length === 0) {
            error = `Expected a length at position ${i}.`;
            break;
        }
        yield frame(`Read length ${digits} at offset ${digitStart}.`, 1, [digitStart, i], { length: Number(digits) });
        step += 1;

        const op = cigar[i] ?? "";
        if (!isOp(op)) {
            error = `Unknown operation "${op}" at position ${i}.`;
            break;
        }
        yield frame(`Read operation ${op}.`, 2, [i, i + 1], { op });
        step += 1;

        const length = Number(digits);
        const effect = consumes(op);
        const beforeQuery = query;
        const beforeReference = reference;
        if (effect.query) query += length;
        if (effect.reference) reference += length;
        ops.push({ length, op, query, reference });

        for (let k = digitStart; k <= i; k += 1) states.set(k, "sorted");
        const line = op === "H" || op === "P" ? 5 : effect.query && effect.reference ? 3 : 4;
        yield frame(
            `${op} consumes ${effect.query ? length : 0} read bases and ${effect.reference ? length : 0} reference bases (now ${query}, ${reference}).`,
            line,
            [digitStart, i + 1],
            { op, length, queryBefore: beforeQuery, referenceBefore: beforeReference },
        );
        step += 1;
        i += 1;
    }

    if (error.length > 0) {
        yield frame(`Error: ${error}`, 2, [i, Math.min(i + 1, cigar.length)], { error });
        step += 1;
    }

    yield frame(
        `Done: ${ops.length} operations span ${query} read bases and ${reference} reference bases.`,
        6,
        null,
        { ops: ops.map((o) => `${o.length}${o.op}`).join(","), error },
    );
}

const module: AlgorithmModule = {
    id: "cigar-parsing",
    name: "CIGAR String Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(operations)" },
    defaultInput: { cigar: "5H10M2I3D5M2S" },
    visualType: "text",
    run,
    pseudocode: [
        "start at read and reference positions 0 with an empty operation list",
        "read a run of digits for the operation length",
        "read the next letter for the operation code",
        "M, =, or X advance both read and reference",
        "I or S advance read only; D or N advance reference only",
        "H and P advance neither; record the operation and repeat",
        "report the read span, reference span, and operation list",
    ],
    education: {
        intuition:
            "An alignment is a sequence of columns, but storing every column is wasteful when long stretches agree. CIGAR compresses those stretches into runs: a number says how many columns, and a letter says which sequences those columns consume. Reconstructing the spans is just adding the runs according to the letter.",
        invariants: [
            "The read span equals the sum of lengths for M, =, X, I, and S.",
            "The reference span equals the sum of lengths for M, =, X, D, and N.",
            "Every operation records the running spans after it is applied.",
        ],
        correctness:
            "Each operation letter has a fixed consumption rule, and the parser applies exactly that rule to the running positions. Because the runs are processed left to right and the positions only increase, the final positions are the total read and reference spans. Clipping operations H and P consume nothing, which matches their definition as non-aligned decorations.",
        complexityRationale:
            "The parser scans the string once, and each character belongs to exactly one length or operation token. Work per token is constant, so time is linear in the CIGAR length; the operation list and the highlighted entities use space proportional to the number of operations.",
        uses: [
            "Interpreting SAM and BAM alignment records",
            "Computing pileup spans and coverage from reads",
            "Validating alignments before variant calling",
        ],
        references: [
            "Li, H. et al. The Sequence Alignment/Map Format and SAMtools, Bioinformatics, 2009",
            "SAM/BAM Specification, Section 1.4, CIGAR strings",
            "Danecek, P. et al. Twelve years of SAMtools and BCFtools, GigaScience, 2021",
        ],
        workedExample:
            "For 5H10M2I3D5M2S: 5H consumes nothing, 10M consumes 10 of both, 2I consumes 2 read bases, 3D consumes 3 reference bases, 5M consumes 5 of both, and 2S consumes 2 read bases. The read span is 10 + 2 + 5 + 2 = 19 and the reference span is 10 + 3 + 5 = 18.",
    },
};

export default module;
