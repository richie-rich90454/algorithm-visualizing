/**
 * k-mer-spectrum.ts - k-mer Spectrum
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Slide a window of length k across a sequence and count every substring it
 * covers. The multiset of counts is the k-mer spectrum: how many distinct
 * k-mers occur once, twice, three times, and so on. For a random sequence most
 * k-mers are singletons, while a repeat or a conserved region pushes mass into
 * the higher multiplicities, so the spectrum is a compact fingerprint of
 * repetition in the sequence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * k) for n windows compared against the distinct table
 *   Space: O(d) for d distinct k-mers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per distinct k-mer, labeled by the k-mer, height = its count.
 *   - The window being counted is YELLOW (comparing).
 *   - Already counted k-mers are GREEN (sorted); unseen ones stay GRAY.
 *   - meta carries the counts, the spectrum, and the repeat fraction.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    sequence: string;
    k: number;
}

const DEFAULT_TASK: Task = { sequence: "ACGTACGTACGTTGCAAACGT", k: 3 };

function normalize(input: unknown): Task {
    const task = (input as { sequence?: unknown; k?: unknown } | null) ?? {};
    const sequence =
        typeof task.sequence === "string" ? task.sequence.toUpperCase().replace(/[^ACGT]/g, "") : DEFAULT_TASK.sequence;
    const rawK = typeof task.k === "number" && Number.isFinite(task.k) ? Math.trunc(task.k) : DEFAULT_TASK.k;
    const k = Math.max(1, Math.min(6, rawK));
    return { sequence, k };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { sequence, k } = normalize(input);
    const windows = Math.max(0, sequence.length - k + 1);

    const kmers: string[] = [];
    const index = new Map<string, number>();
    for (let i = 0; i < windows; i += 1) {
        const kmer = sequence.slice(i, i + k);
        if (!index.has(kmer)) {
            index.set(kmer, kmers.length);
            kmers.push(kmer);
        }
    }
    kmers.sort();
    kmers.forEach((kmer, at) => index.set(kmer, at));
    const counts = new Array<number>(kmers.length).fill(0);

    let active: string | null = null;
    let stepNumber = 0;
    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = kmers.map((kmer, at) => {
            const count = counts[at] ?? 0;
            let state: EntityState = "idle";
            if (kmer === active) {
                state = "comparing";
            } else if (count > 0) {
                state = "sorted";
            }
            return {
                id: `kmer-${at}`,
                type: "bar" as const,
                label: kmer,
                value: count,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: count,
                metadata: { index: at, kmer, count },
            };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                k,
                length: sequence.length,
                windows,
                distinct: kmers.length,
                counts: Object.fromEntries(kmers.map((kmer, at) => [kmer, counts[at] ?? 0])),
                ...extra,
            },
        };
    };

    yield frame(`Read ${sequence.length} bases and set k = ${k}; there are ${windows} window(s).`, 0);

    for (let i = 0; i < windows; i += 1) {
        yield frame(`Slide the window to position ${i}.`, 1, { position: i });
        const kmer = sequence.slice(i, i + k);
        active = kmer;
        yield frame(`Window ${i} covers ${kmer}.`, 2, { position: i, window: kmer });
        const at = index.get(kmer) as number;
        counts[at] = (counts[at] ?? 0) + 1;
        yield frame(`Increment the count of ${kmer} to ${counts[at]}.`, 3, {
            position: i,
            window: kmer,
            count: counts[at] ?? 0,
        });
    }
    active = null;

    const spectrum = new Map<number, number>();
    for (const count of counts) {
        if (count > 0) {
            spectrum.set(count, (spectrum.get(count) ?? 0) + 1);
        }
    }
    const spectrumEntries = [...spectrum].sort((a, b) => a[0] - b[0]);
    yield frame(
        `Spectrum: ${spectrumEntries.map(([count, howMany]) => `${howMany} k-mer(s) seen ${count} time(s)`).join(", ") || "empty"}.`,
        4,
        { spectrum: Object.fromEntries(spectrumEntries) },
    );

    yield frame(`${kmers.length} distinct k-mer(s) over ${windows} window(s).`, 5, { distinct: kmers.length });
    const repeatFraction = windows > 0 ? 1 - kmers.length / windows : 0;
    yield frame(
        `Repeat fraction is 1 − ${kmers.length}/${windows} = ${repeatFraction.toFixed(3)}; higher means more repeats.`,
        6,
        { repeatFraction: Number(repeatFraction.toFixed(6)) },
    );

    let best = "";
    for (const kmer of kmers) {
        if (best === "" || (counts[index.get(kmer) as number] ?? 0) > (counts[index.get(best) as number] ?? 0)) {
            best = kmer;
        }
    }
    yield frame(
        windows > 0
            ? `Done: ${best} is the most frequent k-mer with ${counts[index.get(best) as number]} occurrence(s).`
            : "Done: the sequence is shorter than k, so the spectrum is empty.",
        7,
        {
            mostFrequent: best,
            mostFrequentCount: windows > 0 ? counts[index.get(best) as number] : 0,
            spectrum: Object.fromEntries(spectrumEntries),
            repeatFraction: Number(repeatFraction.toFixed(6)),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every length-k window of a sequence is a k-mer. Counting how often each distinct k-mer appears turns a long string into a short multiset, and bucketing those counts by multiplicity gives the spectrum. Repeats and conserved stretches create k-mers with count above one, so the shape of the spectrum reveals structure that a single pass over the letters would hide.",
        invariants: [
            "The total number of windows equals the sum over the spectrum of count times multiplicity.",
            "Every distinct k-mer has a positive count.",
            "The repeat fraction equals one minus distinct divided by windows.",
            "The most frequent k-mer has the maximum count in the table.",
        ],
        correctness:
            "The window at position i is exactly the substring of length k starting at i, and there are n - k + 1 such windows, so the loop visits every k-mer occurrence once and the final counts are the true multiplicities. Grouping the counts by value yields the spectrum, and summing count times multiplicity over the spectrum reproduces the number of windows, which checks that no occurrence was lost or double counted.",
        complexityRationale:
            "There are n - k + 1 windows. Slicing a window touches k characters and the hash lookup is expected O(1), so the expected time is O(n * k) with a constant factor for the table. The table holds at most d distinct k-mers, giving O(d) space.",
        uses: [
            "Estimating genome size and repeat content from sequencing reads",
            "Detecting sequencing errors as low-count k-mers",
            "Sketches for fast sequence comparison",
            "Choosing k for de Bruijn graph assembly",
        ],
        references: [
            "R. S. K. Singh et al., K-mer analysis, Bioinformatics (2019)",
            "B. C. L. Lam et al., Theory and practice of k-mer counting, Bioinformatics (2014)",
            "J. Pell et al., Scaling metagenome sequence assembly with probabilistic de Bruijn graphs, PNAS (2012)",
        ],
        workedExample:
            "For ACGTACGT with k = 3 the windows are ACG, CGT, GTA, TAC, ACG, CGT. ACG and CGT each occur twice, while GTA and TAC occur once, so the spectrum is {1: 2, 2: 2} and the repeat fraction is 1 - 4/6 ≈ 0.333.",
    },
    id: "k-mer-spectrum",
    name: "k-mer Spectrum",
    category: "computational-biology",
    complexity: { time: "O(n * k)", space: "O(d)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "array",
    run,
    pseudocode: [
        "read sequence S of length n and k-mer size k",
        "for each start position i from 0 to n - k",
        "w <- S[i .. i+k-1]",
        "count[w] <- count[w] + 1",
        "spectrum[c] <- number of distinct k-mers seen exactly c times",
        "distinct <- number of keys in count",
        "repeat fraction <- 1 - distinct / (n - k + 1)",
        "done: report the spectrum and the most frequent k-mer",
    ],
};

export default module;
