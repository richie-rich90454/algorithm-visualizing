/**
 * open-reading-frame-detection.ts - Open Reading Frame Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An open reading frame (ORF) is a stretch of a DNA sequence that begins with
 * the start codon ATG and continues in the same reading frame until a stop
 * codon (TAA, TAG, or TGA) or the end of the sequence. Genes are read three
 * bases at a time, so there are three forward reading frames, one for each
 * possible offset. Scanning each frame for start codons and extending to the
 * next stop codon recovers every candidate protein-coding region, and a
 * minimum length filters out the many short accidental ones.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for a sequence of n bases, since every base is visited once
 *          per frame and the extension never rewinds
 *   Space: O(n + o) for the frames and the o reported ORFs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One character cell per base, in sequence order.
 *   - The codon being examined is YELLOW (comparing); a start codon is PINK
 *     (pivot); the stop codon that ends a candidate is RED (error); bases of a
 *     recorded ORF are GREEN (sorted).
 *   - meta carries the frame, the candidate span, and every recorded ORF.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    sequence?: string;
    minLength?: number;
}

interface Orf {
    frame: number;
    start: number;
    end: number;
    stop: string;
}

const DEFAULT_SEQUENCE = "ATGAAACCCTAGCCATGTTTTTTTTTAACCATGGGGTAA";
const DEFAULT_MIN_LENGTH = 6;
const STOP_CODONS = new Set(["TAA", "TAG", "TGA"]);

function normalize(input: unknown): { sequence: string; minLength: number } {
    const task = (input as Task | null) ?? {};
    const cleaned =
        typeof task.sequence === "string" ? task.sequence.toUpperCase().replace(/[^ACGT]/g, "").slice(0, 96) : "";
    const sequence = cleaned.length > 0 ? cleaned : DEFAULT_SEQUENCE;
    const raw = Number.isFinite(task.minLength) ? Math.trunc(Number(task.minLength)) : DEFAULT_MIN_LENGTH;
    const minLength = Math.max(3, Math.min(sequence.length, raw));
    return { sequence, minLength };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { sequence, minLength } = normalize(input);
    const n = sequence.length;
    const orfs: Orf[] = [];

    let frameIndex = -1;
    let currentCodon = -1;
    let start = -1;
    let candidateEnd = -1;
    let stopIndex = -1;
    let step = 0;

    const entityState = (index: number): EntityState => {
        let state: EntityState = "idle";
        if (orfs.some((orf) => index >= orf.start && index < orf.end)) state = "sorted";
        if (candidateEnd >= 0 && index >= start && index < candidateEnd) state = "path";
        if (index >= currentCodon && index < currentCodon + 3) state = "comparing";
        if (start >= 0 && index >= start && index < start + 3) state = "pivot";
        if (stopIndex >= 0 && index >= stopIndex && index < stopIndex + 3) state = "error";
        return state;
    };

    const snap = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [...sequence].map((base, index) => ({
            id: `base-${index}`,
            type: "character",
            label: base,
            value: base,
            state: entityState(index),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, frame: frameIndex, position: index % 3 },
        }));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: {
                sequenceLength: n,
                frame: frameIndex,
                codonStart: currentCodon,
                candidateStart: start,
                candidateEnd,
                stopIndex,
                minLength,
                orfSpans: orfs.map((orf) => [orf.frame, orf.start, orf.end]),
                orfStops: orfs.map((orf) => orf.stop),
                orfCount: orfs.length,
                ...extra,
            },
        };
    };

    yield snap(`Read ${n} bases and a minimum ORF length of ${minLength}; scan the three forward frames.`, 0);

    for (let frame = 0; frame < 3; frame += 1) {
        frameIndex = frame;
        start = -1;
        candidateEnd = -1;
        stopIndex = -1;
        currentCodon = -1;
        yield snap(`Begin reading frame ${frame}; codons start at position ${frame}.`, 1);

        let i = frame;
        while (i + 3 <= n) {
            currentCodon = i;
            const codon = sequence.slice(i, i + 3);
            yield snap(`Examine codon ${codon} at positions ${i}..${i + 2}.`, 2);

            if (codon !== "ATG") {
                i += 3;
                continue;
            }

            start = i;
            candidateEnd = i + 3;
            stopIndex = -1;
            yield snap(`Start codon ATG at position ${start}; begin extending the candidate.`, 3);

            let j = i + 3;
            while (j + 3 <= n && !STOP_CODONS.has(sequence.slice(j, j + 3))) {
                candidateEnd = j + 3;
                j += 3;
            }
            const hasStop = j + 3 <= n;
            const end = hasStop ? j : start + 3 * Math.floor((n - start) / 3);
            const stop = hasStop ? sequence.slice(j, j + 3) : "end";
            candidateEnd = end;
            if (hasStop) {
                stopIndex = j;
                currentCodon = j;
            }
            yield snap(
                hasStop
                    ? `Stop codon ${stop} at position ${j}; the candidate spans ${start}..${end - 1}.`
                    : `Sequence ends at ${n}; the candidate spans ${start}..${end - 1} with no stop codon.`,
                4,
            );

            const length = end - start;
            if (length >= minLength) {
                orfs.push({ frame, start, end, stop });
                yield snap(
                    `Length ${length} is at least ${minLength}: record the ORF in frame ${frame}.`,
                    5,
                    { recorded: true, orfLength: length },
                );
            } else {
                yield snap(`Length ${length} is below ${minLength}: discard the candidate.`, 5, {
                    recorded: false,
                    orfLength: length,
                });
            }

            if (hasStop) {
                i = j + 3;
                yield snap(`Resume scanning after the stop codon at position ${j + 3}.`, 6);
            } else {
                i = n;
                yield snap("No stop codon remains, so this frame is finished.", 6);
            }
            start = -1;
            candidateEnd = -1;
            stopIndex = -1;
        }
    }

    frameIndex = -1;
    currentCodon = -1;
    yield snap(
        `Done: ${orfs.length} ORF(s) with lengths [${orfs.map((orf) => orf.end - orf.start).join(", ")}].`,
        7,
        { orfCount: orfs.length },
    );
}

const module: AlgorithmModule = {
    id: "open-reading-frame-detection",
    name: "Open Reading Frame Detection",
    category: "computational-biology",
    complexity: { time: "O(n)", space: "O(n + o)" },
    defaultInput: { sequence: DEFAULT_SEQUENCE, minLength: DEFAULT_MIN_LENGTH },
    visualType: "text",
    run,
    pseudocode: [
        "input: DNA sequence S and minimum ORF length L",
        "for each reading frame f in {0, 1, 2}",
        "scan codons S[f + 3k .. f + 3k + 2]",
        "if the codon is a start codon ATG, remember its position",
        "extend until a stop codon TAA, TAG, or TGA, or the end",
        "if the span is at least L bases, record the ORF",
        "resume scanning after the stop codon",
        "done: report every ORF with its frame, start, end, and length",
    ],
    education: {
        intuition:
            "The genetic code is read in triplets, so a sequence has three possible forward readings depending on where you start. Within one reading, a start codon opens a candidate gene and the first stop codon closes it. Sliding a three-base window through each reading and remembering the last start is all it takes; the minimum length simply throws away candidates too short to be plausible proteins.",
        invariants: [
            "Every codon examined starts at an index congruent to its frame modulo three.",
            "A candidate always begins with ATG and has a length that is a multiple of three.",
            "After a stop codon the scan resumes at the base after it, so recorded ORFs in one frame never overlap.",
            "Every recorded ORF ends at a stop codon or at the end of the sequence.",
        ],
        correctness:
            "In a fixed frame, the scan visits the codons in order and starts a candidate exactly at each ATG that is not already inside a previous candidate. The extension advances one codon at a time while the codon is not a stop, so it halts precisely at the first stop codon or at the sequence end, which is the definition of the ORF. Recording the span before the stop codon and resuming after it gives each base at most one recorded ORF per frame, and doing this for all three frames enumerates every ORF. The test compares against an independent string-search oracle that locates ATG with indexOf and extends with the same stop rule.",
        complexityRationale:
            "Within a frame the extension pointer only moves forward, and after a candidate the scan resumes at or beyond the old pointer, so each base is examined a constant number of times per frame. Three frames give O(n) time. The character cells hold one entry per base and the ORF list holds one entry per reported region, for O(n + o) space.",
        uses: [
            "Gene prediction in prokaryotic genomes, where genes are dense",
            "Finding coding sequences in cDNA and expressed sequence tags",
            "Validating a sequenced plasmid or synthetic construct",
            "Preprocessing reads before protein-level search",
        ],
        references: [
            "J. C. Setubal and J. Meidanis, Introduction to Computational Molecular Biology, 1997",
            "R. Durbin, S. Eddy, A. Krogh, G. Mitchison, Biological Sequence Analysis, 1998",
            "N. C. Jones and P. A. Pevzner, An Introduction to Bioinformatics Algorithms, 2004",
        ],
        workedExample:
            "In ATGAAACCCTAG the first frame starts with ATG, extends AAA and CCC, and stops at TAG, giving the ORF 0..9 of length 9. Scanning resumes at position 12, and the other two frames are read the same way. A minimum length of 6 keeps the 9-base ORF and drops a bare ATG followed immediately by a stop.",
    },
};

export default module;
