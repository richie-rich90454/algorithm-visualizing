/**
 * spliced-alignment.test.ts - Exhaustive exon-placement oracle, frame shape,
 * full pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./spliced-alignment";

const MATCH = 2;
const MISMATCH = -1;
const DONOR_COST = 2;
const INTRON_COST = 1;

interface Model {
    genome: string;
    mrna: string;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: every increasing exon placement and every intron mask. */
function brute(model: Model): number {
    const genome = model.genome;
    const mrna = model.mrna;
    const m = mrna.length;
    const g = genome.length;
    if (m === 0) {
        return 0;
    }
    const positions = new Array<number>(m).fill(0);
    let best = Number.NEGATIVE_INFINITY;
    const evaluate = (): void => {
        for (let mask = 0; mask < 1 << (m - 1); mask += 1) {
            let score = 0;
            for (let i = 0; i < m; i += 1) {
                score += mrna[i] === genome[positions[i] as number] ? MATCH : MISMATCH;
            }
            let valid = true;
            for (let i = 1; i < m && valid; i += 1) {
                const a = positions[i - 1] as number;
                const b = positions[i] as number;
                if ((mask & (1 << (i - 1))) === 0) {
                    if (b !== a + 1) {
                        valid = false;
                    }
                    continue;
                }
                if (b - a < 3) {
                    valid = false;
                    break;
                }
                if (!(genome[a + 1] === "G" && genome[a + 2] === "T")) {
                    valid = false;
                    break;
                }
                if (!(genome[b - 2] === "A" && genome[b - 1] === "G")) {
                    valid = false;
                    break;
                }
                score -= DONOR_COST + INTRON_COST * (b - a - 1);
            }
            if (valid) {
                best = Math.max(best, score);
            }
        }
    };
    const choose = (index: number, from: number): void => {
        if (index === m) {
            evaluate();
            return;
        }
        for (let p = from; p < g; p += 1) {
            positions[index] = p;
            choose(index + 1, p + 1);
        }
    };
    choose(0, 0);
    return best;
}

function answer(input: unknown): number {
    const frames = collect(input);
    return Number(frames[frames.length - 1]?.meta["score"]);
}

describe("SplicedAlignment", () => {
    const models: Model[] = [
        { genome: "ACGTGTAGAC", mrna: "ACGTAC" },
        { genome: "ACGTACGT", mrna: "ACGT" },
        { genome: "GTAAAG", mrna: "AA" },
        { genome: "ACGTGTAAAAGACGT", mrna: "ACGTACGT" },
        { genome: "AAAA", mrna: "" },
    ];

    it("matches the exhaustive exon-placement oracle", () => {
        for (const model of models) {
            expect(answer(model)).toBe(brute(model));
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(frame.description.trim().length).toBeGreaterThanOrEqual(10);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("references every pseudocode line and stays in range", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const seen = new Set<number>();
        for (const frame of frames) {
            const line = frame.codeLineNumber;
            expect(line).toBeTypeOf("number");
            expect(line as number).toBeGreaterThanOrEqual(0);
            expect(line as number).toBeLessThan(lines.length);
            seen.add(line as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("carries all seven education fields", () => {
        const education = mod.education;
        expect(education).toBeDefined();
        for (const field of [
            "intuition",
            "invariants",
            "correctness",
            "complexityRationale",
            "uses",
            "references",
            "workedExample",
        ] as const) {
            const value = education?.[field];
            if (Array.isArray(value)) {
                expect(value.length).toBeGreaterThan(0);
            } else {
                expect(String(value ?? "").trim().length).toBeGreaterThan(0);
            }
        }
    });
});
