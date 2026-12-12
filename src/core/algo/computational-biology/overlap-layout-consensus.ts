/**
 * overlap-layout-consensus.ts – Greedy Overlap-Layout-Consensus Assembly
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Reads from a sequencing experiment overlap because neighboring fragments
 * cover shared parts of the genome. The overlap-layout-consensus approach
 * scores every ordered pair of reads by the longest suffix of the first that
 * equals a prefix of the second, repeatedly merges the best-scoring pair into
 * one longer contig, and stops when nothing overlaps any more. It is the
 * assembly strategy that dominated before de Bruijn graphs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R^2 · L^2) per round with R reads and average length L, O(R) rounds
 *   Space: O(R · L) for the contigs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each contig is a node labeled with its sequence.
 *   - The pair under evaluation is joined by an edge labeled with the overlap.
 *   - The pair being scored is YELLOW; the chosen merge is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every original read is a substring of exactly one final contig.
 *   - No two final contigs have a positive overlap.
 *   - Merging never shortens a contig, so the process terminates.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_READS = ["ATTAC", "TACGG", "CGGTA"];

function overlapLength(a: string, b: string): number {
    let length = Math.min(a.length, b.length);
    while (length > 0 && a.slice(a.length - length) !== b.slice(0, length)) length -= 1;
    return length;
}

function makeNodes(contigs: string[], states: EntityState[]): VisualEntity[] {
    return contigs.map((contig, index) => ({
        id: `node-${index}`,
        type: "node" as const,
        label: contig,
        value: contig,
        state: (states[index] ?? "unvisited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, length: contig.length },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { reads?: string[] } | null) ?? {};
    const reads = (task.reads ?? DEFAULT_READS).filter(
        (read) => typeof read === "string" && read.length > 0,
    );
    let contigs = [...reads];
    let step = 0;
    let merges = 0;

    const snap = (
        description: string,
        line: number,
        states: EntityState[],
        edge: VisualEdge | null = null,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(contigs, states),
        edges: edge ? [edge] : [],
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { contigs: [...contigs], reads: reads.length, merges, ...meta },
    });

    yield snap(
        `Start with ${contigs.length} read(s) as separate contigs.`,
        0,
        contigs.map(() => "unvisited"),
    );

    if (contigs.length === 0) {
        yield snap("No reads were supplied, so no contigs can be built.", 7, [], null, {
            finalContigs: 0,
        });
        return;
    }

    while (contigs.length > 1) {
        yield snap(
            `Round ${merges + 1}: scan every ordered pair for an overlap.`,
            2,
            contigs.map(() => "active"),
        );

        let bestOverlap = -1;
        let bestI = 0;
        let bestJ = 1;
        let bestMerged = "";
        for (let i = 0; i < contigs.length; i += 1) {
            for (let j = 0; j < contigs.length; j += 1) {
                if (i === j) continue;
                const a = contigs[i] as string;
                const b = contigs[j] as string;
                const overlap = overlapLength(a, b);
                const merged = a + b.slice(overlap);
                const better =
                    overlap > bestOverlap ||
                    (overlap === bestOverlap &&
                        (merged < bestMerged ||
                            (merged === bestMerged && (i < bestI || (i === bestI && j < bestJ)))));
                yield snap(
                    `overlap("${a}", "${b}") = ${overlap}.`,
                    1,
                    contigs.map((_, index) =>
                        index === i || index === j ? "comparing" : "unvisited",
                    ),
                    {
                        id: `edge-${i}-${j}`,
                        sourceId: `node-${i}`,
                        targetId: `node-${j}`,
                        label: String(overlap),
                        state: "comparing",
                        directed: false,
                    },
                    { pair: `${i},${j}`, overlap },
                );
                if (better) {
                    bestOverlap = overlap;
                    bestI = i;
                    bestJ = j;
                    bestMerged = merged;
                }
            }
        }

        if (bestOverlap <= 0) {
            yield snap(
                "No pair has a positive overlap, so the layout is finished.",
                2,
                contigs.map(() => "sorted"),
                null,
                {
                    bestOverlap: 0,
                },
            );
            break;
        }

        yield snap(
            `Best pair is ${bestI} → ${bestJ} with overlap ${bestOverlap}.`,
            3,
            contigs.map((_, index) => (index === bestI || index === bestJ ? "pivot" : "unvisited")),
            {
                id: `edge-best`,
                sourceId: `node-${bestI}`,
                targetId: `node-${bestJ}`,
                label: String(bestOverlap),
                state: "pivot",
                directed: true,
            },
            { bestI, bestJ, bestOverlap },
        );

        const left = contigs[bestI] as string;
        const right = contigs[bestJ] as string;
        contigs[bestI] = bestMerged;
        merges += 1;
        yield snap(
            `Merge "${left}" and "${right}" into "${bestMerged}" (length ${bestMerged.length}).`,
            4,
            contigs.map((_, index) => (index === bestI ? "sorted" : "unvisited")),
            null,
            { merged: bestMerged, mergedLength: bestMerged.length },
        );

        contigs = contigs.filter((_, index) => index !== bestJ);
        yield snap(
            `Remove the absorbed contig; ${contigs.length} contig(s) remain.`,
            5,
            contigs.map(() => "sorted"),
            null,
            { remaining: contigs.length },
        );
    }

    yield snap(
        `Final contigs: ${contigs.map((contig) => `"${contig}"`).join(", ")}.`,
        6,
        contigs.map(() => "sorted"),
        null,
        { finalContigs: contigs.length },
    );
    yield snap(
        `Done after ${merges} merge(s).`,
        7,
        contigs.map(() => "sorted"),
        null,
        {
            finalContigs: contigs.length,
            merges,
        },
    );
}

const module: AlgorithmModule = {
    id: "overlap-layout-consensus",
    name: "Overlap-Layout-Consensus Assembly",
    category: "computational-biology",
    complexity: { time: "O(R²·L²) per round", space: "O(R·L)" },
    defaultInput: { reads: DEFAULT_READS },
    visualType: "graph",
    run,
    pseudocode: [
        "contigs ← the input reads",
        "for every ordered pair (a, b): overlap(a, b) ← longest suffix of a equal to a prefix of b",
        "while more than one contig remains and some overlap is positive",
        "pick the pair with the largest overlap, breaking ties lexicographically",
        "merge b into a: a ← a + b[overlap..]",
        "remove b and recompute overlaps for the merged contig",
        "contigs ← the remaining sequences",
        "done: return the assembled contigs",
    ],
    education: {
        intuition:
            "Two reads that come from neighboring places in the genome share a stretch at their junction. Gluing the first read to the part of the second that sticks out past that stretch produces a longer, still correct sequence. Repeating the best glue first is a greedy heuristic: it is fast and often good, but it can make a locally attractive merge that later prevents a better global assembly.",
        invariants: [
            "Every contig formed so far contains all the reads merged into it as substrings.",
            "Merging two contigs with overlap k yields a string of length |a| + |b| - k.",
            "The number of contigs decreases by one on every successful merge, so the loop terminates.",
        ],
        correctness:
            "When the overlap of a and b is k, the merged string is exactly a followed by the unmatched suffix of b, so a and b are both substrings of it; by induction every read in a contig is a substring of its final sequence. The loop ends when no ordered pair has positive overlap, which is the maximality condition for the greedy layout. For error-free reads drawn from one genome and a tie-free overlap order, each merge joins true neighbors and the single final contig equals the covered genome. The greedy choice is not guaranteed to be the shortest superstring, which is why real assemblers add error correction and graph structures.",
        complexityRationale:
            "There are R contigs initially. Each round evaluates R(R-1) ordered pairs, and an overlap computation compares up to L characters for each of L shift positions, so one round is O(R^2 L^2). Each round removes one contig, giving O(R) rounds. Space is the total length of the contigs, O(RL).",
        uses: [
            "Assembling genomes from long reads where overlaps are reliable",
            "Building contigs from expressed sequence tags",
            "Teaching greedy assembly and its failure modes",
            "Constructing a draft assembly before graph-based polishing",
        ],
        references: [
            "E. W. Myers et al., A whole-genome assembly of Drosophila, Science 287 (2000)",
            "M. Pop, S. L. Salzberg, Bioinformatics challenges of new sequencing technology, Trends in Genetics (2008)",
            "J. D. Kececioglu and E. W. Myers, Combinatorial algorithms for DNA sequence assembly, Algorithmica (1995)",
        ],
        workedExample:
            "With reads ATTAC, TACGG and CGGTA the best overlap is 3: the suffix TAC of ATTAC equals the prefix TAC of TACGG, giving ATTACGG. The merged contig ends in CGG, which is the prefix of CGGTA, so the next merge gives ATTACGGTA. No positive overlap remains and the final contig contains all three reads.",
    },
};

export default module;
