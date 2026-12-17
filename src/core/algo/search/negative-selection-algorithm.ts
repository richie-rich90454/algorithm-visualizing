/**
 * negative-selection-algorithm.ts – Negative Selection Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Inspired by how the immune system learns to tolerate the body's own cells,
 * negative selection builds a detector set that must *not* match anything in a
 * self set. Random binary strings are proposed one at a time; a candidate is
 * discarded when its Hamming distance to any self string is at most the
 * matching radius r, and kept otherwise. The surviving detectors are then used
 * to classify samples: a sample that matches a detector is deemed non-self,
 * otherwise it is treated as self.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(attempts × |self| × L) for generation, O(|detectors| × L) per sample
 *   Space: O(|self| + |detectors|) strings of length L
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows of cells are binary strings: self first, then detectors, then the
 *     candidate or sample currently under test.
 *   - The string under test is YELLOW (comparing).
 *   - A rejected candidate is RED (error) and its closest self row is PINK.
 *   - An accepted detector is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const LENGTH = 8;
const RADIUS = 2;
const SELF = ["00110011", "00110110", "00111001", "11001100", "11010010", "00001111"];

/** A small deterministic linear congruential generator. */
function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function hamming(a: string, b: string): number {
    let distance = 0;
    for (let i = 0; i < LENGTH; i += 1) {
        if ((a[i] ?? "0") !== (b[i] ?? "0")) {
            distance += 1;
        }
    }
    return distance;
}

function makeCells(rows: string[], states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    rows.forEach((bits, row) => {
        for (let col = 0; col < LENGTH; col += 1) {
            const bit = bits[col] ?? "0";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: bit,
                value: Number(bit),
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, kind: row < SELF.length ? "self" : "detector" },
            });
        }
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { seed?: number; detectors?: number; attempts?: number } | null) ?? {};
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const target = Math.max(1, Math.min(6, Math.floor(cfg.detectors ?? 5)));
    const maxAttempts = Math.max(10, Math.min(80, Math.floor(cfg.attempts ?? 60)));
    const rnd = lcg(seed);

    const detectors: string[] = [];
    let attempts = 0;
    let step = 0;

    const randomBits = (): string =>
        Array.from({ length: LENGTH }, () => (rnd() < 0.5 ? "1" : "0")).join("");

    const frame = (
        rows: string[],
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(rows, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            attempts,
            detectors: detectors.length,
            radius: RADIUS,
            ...extra,
        },
    });

    yield frame(
        [...SELF],
        new Map(),
        `Self set of ${SELF.length} normal strings, each ${LENGTH} bits long.`,
        0,
    );
    step += 1;

    while (detectors.length < target && attempts < maxAttempts) {
        attempts += 1;
        const candidate = randomBits();
        const rows = [...SELF, ...detectors, candidate];
        const candidateRow = rows.length - 1;

        const candidateStates = new Map<string, EntityState>();
        for (let col = 0; col < LENGTH; col += 1) {
            candidateStates.set(`${candidateRow},${col}`, "comparing");
        }
        yield frame(
            rows,
            candidateStates,
            `Attempt ${attempts}: inspect candidate ${candidate}.`,
            1,
        );
        step += 1;

        let closest = 0;
        let minDistance = Infinity;
        for (let index = 0; index < SELF.length; index += 1) {
            const distance = hamming(candidate, SELF[index] as string);
            if (distance < minDistance) {
                minDistance = distance;
                closest = index;
            }
        }

        if (minDistance <= RADIUS) {
            const rejectStates = new Map<string, EntityState>();
            for (let col = 0; col < LENGTH; col += 1) {
                rejectStates.set(`${candidateRow},${col}`, "error");
                rejectStates.set(`${closest},${col}`, "highlight");
            }
            yield frame(
                rows,
                rejectStates,
                `Distance ${minDistance} to self string ${closest} ≤ r = ${RADIUS} – discard the candidate.`,
                2,
            );
            step += 1;
        } else {
            detectors.push(candidate);
            const acceptStates = new Map<string, EntityState>();
            const acceptedRow = SELF.length + detectors.length - 1;
            for (let col = 0; col < LENGTH; col += 1) {
                acceptStates.set(`${acceptedRow},${col}`, "sorted");
            }
            yield frame(
                [...SELF, ...detectors],
                acceptStates,
                `Nearest self string is ${minDistance} away > r = ${RADIUS} – keep detector ${detectors.length}.`,
                3,
                { detector: candidate, closestDistance: minDistance },
            );
            step += 1;
        }
    }

    yield frame(
        [...SELF, ...detectors],
        new Map(),
        `Detector generation finished after ${attempts} attempts with ${detectors.length} detectors.`,
        4,
    );
    step += 1;

    const samples = [SELF[0] as string, randomBits(), randomBits()];
    for (const sample of samples) {
        const rows = [...SELF, ...detectors, sample];
        const sampleRow = rows.length - 1;
        let nearest = Infinity;
        for (const detector of detectors) {
            nearest = Math.min(nearest, hamming(sample, detector));
        }
        const verdict = nearest <= RADIUS ? "non-self" : "self";

        const sampleStates = new Map<string, EntityState>();
        for (let col = 0; col < LENGTH; col += 1) {
            sampleStates.set(`${sampleRow},${col}`, verdict === "non-self" ? "error" : "sorted");
        }
        yield frame(
            rows,
            sampleStates,
            `Sample ${sample}: nearest detector is ${Number.isFinite(nearest) ? nearest : "∞"} away → ${verdict}.`,
            5,
            { sample, verdict },
        );
        step += 1;
    }

    yield frame(
        [...SELF, ...detectors],
        new Map(),
        `Done: ${detectors.length} detectors cover the non-self space outside radius ${RADIUS}.`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The immune system must react to invaders without attacking the body. Negative selection mirrors that: instead of learning what is foreign, it learns detectors that fail to match what is self. Any future sample that trips a detector is therefore suspicious, because it looks unlike anything the system was told to tolerate.",
        invariants: [
            "Every stored detector has Hamming distance greater than r from every self string.",
            "The self set never changes during generation.",
            "A sample identical to a self string can never match a detector.",
        ],
        correctness:
            "By construction a candidate enters the detector set only after the distance check against all self strings fails to find a match within r, so the detector set is disjoint from the r-neighborhood of self. Classification is then a direct lookup: if a sample lies within r of some detector it is labeled non-self, otherwise self. This makes false positives on the self set impossible for exact matching, though random sampling may leave gaps in the non-self space.",
        complexityRationale:
            "Each attempt compares one candidate against every self string, costing O(|self| × L) bit comparisons, and at most maxAttempts attempts are made. Classification compares a sample with each detector, O(|detectors| × L). Storage is the self and detector strings, each of length L.",
        uses: [
            "Anomaly and intrusion detection",
            "Fault detection in industrial control signals",
            "Teaching the distinction between positive and negative learning",
        ],
        references: [
            "Forrest, Perelson, Allen, and Cherukuri, Self-Nonself Discrimination in a Computer, IEEE Symposium on Security and Privacy, 1994",
            "Dasgupta and Niño, Immunological Computation: Theory and Applications, CRC Press, 2008",
        ],
        workedExample:
            "With r = 2 and self 00110011, the candidate 00111100 differs in bits 4 and 5, a distance of 2, so it is rejected. The candidate 11000000 differs in five positions and is accepted. A later sample equal to 00110011 matches no detector and is classified as self.",
    },
    id: "negative-selection-algorithm",
    name: "Negative Selection Algorithm",
    category: "searching",
    complexity: { time: "O(attempts × self × L)", space: "O(self + detectors)" },
    defaultInput: { seed: 12345, detectors: 5, attempts: 60 },
    visualType: "grid",
    run,
    pseudocode: [
        "collect a self set of normal binary strings",
        "generate a random candidate detector",
        "if it matches any self string within radius r, discard it",
        "otherwise add it to the detector set",
        "repeat until enough detectors exist or attempts run out",
        "classify a sample: non-self if it matches any detector",
        "done: report the detector count and sample verdicts",
    ],
};

export default module;
