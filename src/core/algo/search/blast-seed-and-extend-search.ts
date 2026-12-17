/**
 * blast-seed-and-extend-search.ts – BLAST Seed-and-Extend Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * BLAST is a heuristic homology search. It indexes every k-mer of a database,
 * looks up the k-mers of a query, and treats each exact word hit as a seed.
 * Around each seed it extends the ungapped alignment left and right, keeping
 * the best running score on each side. The resulting highest-scoring segment
 * pairs (HSPs) are filtered by a threshold and ranked. Exact words make the
 * search heuristic rather than exhaustive, but each reported HSP is a real
 * local alignment.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|D| + |Q|·seeds·(|Q| + |D|)) worst case for the simple scan
 *   Space: O(|D|) for the k-mer index
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Query and database characters are drawn as two rows.
 *   - A seed hit is YELLOW in both rows.
 *   - An extended HSP is GREEN, and the best HSP is PINK.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Match scores +2 and mismatch scores −1.
 *   - Extensions are ungapped: they follow one diagonal.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "../string/string-util";

const MATCH = 2;
const MISMATCH = -1;

interface Hsp {
    qStart: number;
    qEnd: number;
    dStart: number;
    dEnd: number;
    score: number;
}

function makeRows(
    query: string,
    database: string,
    qStates: Map<number, EntityState> = new Map(),
    dStates: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const q = makeCharacters(query, "query").map((entity) => {
        const index = Number(entity.metadata["index"]);
        return { ...entity, state: qStates.get(index) ?? "idle" };
    });
    const d = makeCharacters(database, "db").map((entity) => {
        const index = Number(entity.metadata["index"]);
        return { ...entity, state: dStates.get(index) ?? "idle" };
    });
    return [...q, ...d];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { query?: string; database?: string; k?: number; threshold?: number } | null) ??
        {};
    const query = typeof task.query === "string" ? task.query : "GATTACA";
    const database = typeof task.database === "string" ? task.database : "GATCGATTACAG";
    const k = Number.isInteger(task.k) && (task.k as number) > 0 ? (task.k as number) : 2;
    const threshold = typeof task.threshold === "number" ? task.threshold : 6;

    let step = 0;
    const frame = (
        qStates: Map<number, EntityState>,
        dStates: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeRows(query, database, qStates, dStates),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { queryLength: query.length, databaseLength: database.length, ...extra },
    });

    yield frame(
        new Map(),
        new Map(),
        `BLAST-style search of a ${query.length}-character query in a ${database.length}-character database (k = ${k}).`,
        0,
    );

    const index = new Map<string, number[]>();
    for (let d = 0; d + k <= database.length; d += 1) {
        const word = database.slice(d, d + k);
        const positions = index.get(word) ?? [];
        positions.push(d);
        index.set(word, positions);
    }
    yield frame(
        new Map(),
        new Map(),
        `Indexed ${index.size} distinct ${k}-mer(s) of the database.`,
        1,
    );

    const hsps: Hsp[] = [];
    const seen = new Set<string>();
    for (let qi = 0; qi + k <= query.length; qi += 1) {
        const seed = query.slice(qi, qi + k);
        const hits = index.get(seed) ?? [];
        const qSeed = new Map<number, EntityState>();
        for (let p = qi; p < qi + k; p += 1) qSeed.set(p, "highlight");
        yield frame(
            qSeed,
            new Map(),
            `Query seed "${seed}" at ${qi}: ${hits.length} database hit(s).`,
            2,
        );

        for (const dj of hits) {
            const dSeed = new Map<number, EntityState>();
            for (let p = dj; p < dj + k; p += 1) dSeed.set(p, "comparing");
            yield frame(
                new Map(qSeed),
                dSeed,
                `Seed hit at query ${qi}, database ${dj}: extend along the diagonal.`,
                3,
            );

            let leftGain = 0;
            let leftSum = 0;
            let bestLeft = 0;
            for (let p = qi - 1; p >= 0; p -= 1) {
                const dpos = p + dj - qi;
                if (dpos < 0) break;
                leftSum += query[p] === database[dpos] ? MATCH : MISMATCH;
                if (leftSum > leftGain) {
                    leftGain = leftSum;
                    bestLeft = qi - p;
                }
            }

            let rightGain = 0;
            let rightSum = 0;
            let bestRight = 0;
            for (let p = qi + k; p < query.length; p += 1) {
                const dpos = p + dj - qi;
                if (dpos >= database.length) break;
                rightSum += query[p] === database[dpos] ? MATCH : MISMATCH;
                if (rightSum > rightGain) {
                    rightGain = rightSum;
                    bestRight = p - (qi + k) + 1;
                }
            }

            const score = k * MATCH + leftGain + rightGain;
            const qStart = qi - bestLeft;
            const qEnd = qi + k - 1 + bestRight;
            const dStart = qStart + dj - qi;
            const dEnd = qEnd + dj - qi;

            const qExt = new Map<number, EntityState>();
            const dExt = new Map<number, EntityState>();
            for (let p = qStart; p <= qEnd; p += 1) qExt.set(p, "active");
            for (let p = dStart; p <= dEnd; p += 1) dExt.set(p, "active");
            yield frame(
                qExt,
                dExt,
                `Extended left by ${leftGain} and right by ${rightGain}: raw score ${score}.`,
                4,
                { leftGain, rightGain, score },
            );

            const key = `${qStart}-${qEnd}-${dStart}`;
            if (!seen.has(key)) {
                seen.add(key);
                hsps.push({ qStart, qEnd, dStart, dEnd, score });
                yield frame(
                    qExt,
                    dExt,
                    `Recorded HSP Q[${qStart}..${qEnd}] ↔ D[${dStart}..${dEnd}] with score ${score}.`,
                    5,
                    { score, qStart, qEnd, dStart, dEnd },
                );
            }
        }
    }

    const kept = hsps
        .filter((hsp) => hsp.score >= threshold)
        .sort((a, b) => b.score - a.score || a.qStart - b.qStart || a.dStart - b.dStart);

    yield frame(
        new Map(),
        new Map(),
        `Threshold ${threshold}: kept ${kept.length} of ${hsps.length} HSP(s).`,
        6,
        { kept: kept.length, recorded: hsps.length, threshold },
    );

    yield frame(
        new Map(),
        new Map(),
        kept.length === 0
            ? "No HSP meets the threshold."
            : `Ranked ${kept.length} HSP(s) by score.`,
        7,
        { ranked: kept.map((hsp) => hsp.score) },
    );

    const best = kept[0];
    const finalQ = new Map<number, EntityState>();
    const finalD = new Map<number, EntityState>();
    if (best) {
        for (let p = best.qStart; p <= best.qEnd; p += 1) finalQ.set(p, "sorted");
        for (let p = best.dStart; p <= best.dEnd; p += 1) finalD.set(p, "sorted");
    }
    yield frame(
        finalQ,
        finalD,
        best
            ? `Done: best HSP is Q[${best.qStart}..${best.qEnd}] ↔ D[${best.dStart}..${best.dEnd}] with score ${best.score}.`
            : "Done: no significant local alignment was found.",
        8,
        {
            bestScore: best ? best.score : 0,
            hspCount: kept.length,
            hsps: kept.map((hsp) => ({
                qStart: hsp.qStart,
                qEnd: hsp.qEnd,
                dStart: hsp.dStart,
                dEnd: hsp.dEnd,
                score: hsp.score,
            })),
        },
    );
}

const module: AlgorithmModule = {
    id: "blast-seed-and-extend-search",
    name: "BLAST Seed-and-Extend Search",
    category: "searching",
    complexity: { time: "O(|D| + seeds·(|Q| + |D|))", space: "O(|D|)" },
    defaultInput: { query: "GATTACA", database: "GATCGATTACAG", k: 2, threshold: 6 },
    visualType: "text",
    run,
    pseudocode: [
        "given query Q, database D, word length k, and score threshold",
        "index every k-mer of D by its start position",
        "for each k-mer of Q, look up matching database positions",
        "for each seed hit, extend the alignment left and right",
        "track the best running score on each side of the seed",
        "record the highest-scoring segment pair (HSP)",
        "discard HSPs whose score is below the threshold",
        "rank the surviving HSPs by score",
        "done: report the ranked HSPs",
    ],
    education: {
        intuition:
            "Comparing two long sequences character by character is expensive. BLAST bets that a real similarity contains at least one short exact word. It finds those words cheaply with an index, then extends each hit along its diagonal while the alignment keeps looking promising. Only the best local segments survive.",
        invariants: [
            "Every seed is an exact k-character match between query and database.",
            "An HSP stays on one diagonal, so it is ungapped.",
            "The recorded score equals the sum of match and mismatch scores over the HSP.",
        ],
        correctness:
            "For each seed, the left and right extensions maximize the running sum independently, so the union is the best-scoring ungapped segment containing that seed. Deduplication keeps one copy of each identical interval, and thresholding only removes low scores. The search is heuristic because a similar region without an exact k-mer seed can be missed, but every reported HSP is verified by construction.",
        complexityRationale:
            "Building the index scans the database once, O(|D|) time and space. In the worst case every query k-mer hits everywhere and each extension scans the whole overlap, giving the stated product. Real sequences have far fewer hits, which is why seed-and-extend is practical.",
        uses: [
            "Homology search in nucleotide and protein databases",
            "Read mapping and local alignment in bioinformatics pipelines",
            "A template for heuristic search when exact comparison is too costly",
        ],
        references: [
            "Altschul, S. F., Gish, W., Miller, W., Myers, E. W., Lipman, D. J., Basic Local Alignment Search Tool, Journal of Molecular Biology 215 (1990)",
            "Karlin, S. and Altschul, S. F., Methods for Assessing the Statistical Significance of Molecular Sequence Features, PNAS 87 (1990)",
        ],
        workedExample:
            "The query GATTACA seeds the database GATCGATTACAG on GA, AT, and TA. The seed at query 0, database 4 extends to the full seven-character match, scoring 14, and is ranked first.",
    },
};

export default module;
