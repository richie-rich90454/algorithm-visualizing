/**
 * peptide-sequencing-dp.ts - De Novo Peptide Sequencing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A tandem mass spectrum lists the masses of peptide fragments together with
 * their intensities. Consecutive fragments in a peptide differ by one amino
 * acid residue mass, so a peptide corresponds to a path through the spectrum
 * from mass 0 to the precursor mass, stepping by residue masses. The DP scores
 * each reachable mass with the best summed intensity of any such path:
 *
 *   dp[m + r] = max(dp[m + r], dp[m] + intensity[m + r])
 *
 * for every peak mass m and residue mass r such that m + r is also a peak.
 * A backtrace from the precursor recovers the residue sequence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P * R)
 *   Space: O(P)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The peak being extended is YELLOW (comparing).
 *   - The destination peak is BLUE (active).
 *   - The best-scoring peptide path is GREEN (sorted).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Peak {
    mass: number;
    intensity: number;
}

interface Residue {
    mass: number;
    code: string;
}

interface Input {
    peaks?: Peak[];
    residues?: Residue[];
    precursor?: number;
}

const DEFAULT_RESIDUES: Residue[] = [
    { mass: 57, code: "G" },
    { mass: 71, code: "A" },
    { mass: 99, code: "V" },
    { mass: 114, code: "L" },
];

const DEFAULT_PEAKS: Peak[] = [
    { mass: 0, intensity: 0 },
    { mass: 57, intensity: 10 },
    { mass: 71, intensity: 5 },
    { mass: 114, intensity: 7 },
    { mass: 128, intensity: 12 },
    { mass: 156, intensity: 4 },
    { mass: 170, intensity: 6 },
    { mass: 227, intensity: 8 },
];

function makeCells(
    masses: number[],
    score: number[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return masses.map((mass, index) => {
        const value = score[index] ?? Number.NEGATIVE_INFINITY;
        const reachable = Number.isFinite(value);
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: reachable ? `${mass}: ${value}` : `${mass}: \u00b7`,
            value: reachable ? value : "unreachable",
            state: states.get(String(index)) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { mass, index },
        };
    });
}

function normalize(input: unknown): { peaks: Peak[]; residues: Residue[]; precursor: number } {
    const task = (input as Input | null) ?? {};
    const residues = (
        Array.isArray(task.residues) && task.residues.length > 0 ? task.residues : DEFAULT_RESIDUES
    )
        .filter((r) => typeof r?.mass === "number" && Number.isFinite(r.mass) && r.mass > 0)
        .slice(0, 20);
    const peaks = (Array.isArray(task.peaks) && task.peaks.length > 0 ? task.peaks : DEFAULT_PEAKS)
        .filter((p) => typeof p?.mass === "number" && Number.isFinite(p.mass))
        .slice(0, 50);
    const precursor =
        typeof task.precursor === "number" && Number.isFinite(task.precursor)
            ? task.precursor
            : 227;
    return { peaks, residues, precursor };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { peaks, residues, precursor } = normalize(input);
    const byMass = new Map<number, number>();
    for (const peak of peaks) {
        byMass.set(peak.mass, Math.max(byMass.get(peak.mass) ?? 0, peak.intensity));
    }
    if (!byMass.has(0)) byMass.set(0, 0);
    if (!byMass.has(precursor)) byMass.set(precursor, 0);
    const masses = [...byMass.keys()].sort((a, b) => a - b);
    const indexOf = new Map<number, number>(masses.map((mass, index) => [mass, index]));
    const score = new Array<number>(masses.length).fill(Number.NEGATIVE_INFINITY);
    const residueAt = new Array<Residue | null>(masses.length).fill(null);
    const start = indexOf.get(0) ?? 0;
    score[start] = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(masses, score),
        edges: [],
        description: `Spectrum with ${masses.length} peaks; precursor ${precursor}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { peaks: masses.length, precursor },
    };
    step += 1;

    for (let mi = 0; mi < masses.length; mi += 1) {
        const mass = masses[mi] ?? 0;
        const base = score[mi] ?? Number.NEGATIVE_INFINITY;
        if (!Number.isFinite(base)) continue;
        yield {
            stepNumber: step,
            entities: makeCells(
                masses,
                score,
                new Map<string, EntityState>([[String(mi), "comparing"]]),
            ),
            edges: [],
            description: `Extend from peak ${mass} with score ${base}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { mass, score: base },
        };
        step += 1;
        for (const residue of residues) {
            const next = mass + residue.mass;
            const ni = indexOf.get(next);
            if (ni === undefined) continue;
            yield {
                stepNumber: step,
                entities: makeCells(
                    masses,
                    score,
                    new Map<string, EntityState>([
                        [String(mi), "comparing"],
                        [String(ni), "active"],
                    ]),
                ),
                edges: [],
                description: `Residue ${residue.code} (${residue.mass}) reaches peak ${next}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { from: mass, to: next, residue: residue.code },
            };
            step += 1;
            const candidate = base + (byMass.get(next) ?? 0);
            yield {
                stepNumber: step,
                entities: makeCells(
                    masses,
                    score,
                    new Map<string, EntityState>([
                        [String(mi), "comparing"],
                        [String(ni), "active"],
                    ]),
                ),
                edges: [],
                description: `Candidate score for ${next}: ${base} + ${byMass.get(next) ?? 0} = ${candidate}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { from: mass, to: next, candidate },
            };
            step += 1;
            const current = score[ni] ?? Number.NEGATIVE_INFINITY;
            if (candidate > current) {
                score[ni] = candidate;
                residueAt[ni] = residue;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        masses,
                        score,
                        new Map<string, EntityState>([[String(ni), "sorted"]]),
                    ),
                    edges: [],
                    description: `dp[${next}] improved to ${candidate} via residue ${residue.code}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { mass: next, score: candidate, residue: residue.code },
                };
                step += 1;
            }
        }
    }

    const endIndex = indexOf.get(precursor) ?? -1;
    const best =
        endIndex >= 0 ? (score[endIndex] ?? Number.NEGATIVE_INFINITY) : Number.NEGATIVE_INFINITY;
    const peptide: string[] = [];
    let cursor = endIndex;
    while (cursor >= 0) {
        const residue = residueAt[cursor];
        if (!residue) break;
        peptide.unshift(residue.code);
        cursor = indexOf.get((masses[cursor] ?? 0) - residue.mass) ?? -1;
    }
    const states = new Map<string, EntityState>();
    let mark = endIndex;
    while (mark >= 0) {
        states.set(String(mark), "sorted");
        const residue = residueAt[mark];
        if (!residue) break;
        mark = indexOf.get((masses[mark] ?? 0) - residue.mass) ?? -1;
    }
    yield {
        stepNumber: step,
        entities: makeCells(masses, score, states),
        edges: [],
        description: Number.isFinite(best)
            ? `Best peptide ${peptide.join("")} scores ${best}.`
            : `No peptide path reaches the precursor ${precursor}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            precursor,
            bestScore: Number.isFinite(best) ? best : 0,
            peptide: peptide.join("") || "none",
        },
    };
}

const module: AlgorithmModule = {
    id: "peptide-sequencing-dp",
    name: "De Novo Peptide Sequencing",
    category: "dynamic-programming",
    complexity: { time: "O(P\u00b7R)", space: "O(P)" },
    defaultInput: { peaks: DEFAULT_PEAKS, residues: DEFAULT_RESIDUES, precursor: 227 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp over the sorted peak masses with dp[0] <- 0",
        "for each mass m in increasing order that is reachable",
        "for each residue mass r",
        "if m + r is a peak mass, candidate <- dp[m] + intensity[m + r]",
        "if candidate improves dp[m + r], set dp[m + r] <- candidate and remember r",
        "answer <- dp[precursor], then backtrack residues from precursor to zero",
    ],
    education: {
        intuition:
            "In a tandem mass spectrum, neighboring peptide fragments differ by exactly one amino acid. That makes the spectrum a graph: peaks are vertices and residue masses are edges. Any peptide matching the spectrum is a path from zero to the precursor, and its evidence is the summed intensity of the peaks it visits. Because edges always increase the mass, the graph is acyclic and can be solved in a single sweep from low to high mass.",
        invariants: [
            "dp[m] is the best summed intensity of any residue path from 0 to m using only processed masses.",
            "A mass with dp[m] equal to negative infinity is not reachable by any residue sequence.",
            "residueAt[m] records the last residue of the best path to m.",
        ],
        correctness:
            "Every path to m + r ends with some residue r from a path to m. Taking the best path to m maximizes the score for that final residue, and maximizing over all residues covers every path. Since masses are processed in increasing order, all predecessors of m + r are final before it is relaxed. Induction on mass proves the table, and following residueAt from the precursor reconstructs the peptide.",
        complexityRationale:
            "There are P peak masses and each is paired with R residue masses, so the relaxation loop runs P*R times. Scores, backpointers, and the peak lookup each store O(P) entries.",
        uses: [
            "De novo peptide identification in mass spectrometry",
            "Database-free protein sequencing",
            "General longest-path scoring on a DAG of prefix states",
        ],
        references: [
            "Dancik, Addona, Clauser, Vath, and Pevzner, De novo peptide sequencing via tandem mass spectrometry, Journal of Computational Biology, 1999",
            "Chen, Kao, Tepel, Rush, and Church, A dynamic programming approach to de novo peptide sequencing via tandem mass spectrometry, Journal of Computational Biology, 2001",
        ],
        workedExample:
            "With residues G=57, A=71, V=99 and peaks at 0, 57, 71, 114, 128, 156, 170, 227, the path 0 -> 57 -> 128 -> 227 spells GAV and collects intensities 0 + 10 + 12 + 8 = 30, the best path in the default spectrum.",
    },
};

export default module;
