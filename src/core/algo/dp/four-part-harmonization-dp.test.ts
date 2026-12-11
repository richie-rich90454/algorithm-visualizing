/**
 * four-part-harmonization-dp.test.ts - Exhaustive voicing-sequence
 * enumeration cross-check, frame shape, full pseudocode coverage,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./four-part-harmonization-dp";

type Voicing = [number, number, number, number];
type Range = [number, number];
interface Ranges {
    bass: Range;
    tenor: Range;
    alto: Range;
    soprano: Range;
}
interface Model {
    chords: number[][];
    melody: number[];
    ranges?: Partial<Ranges>;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function enumerate(chord: number[], soprano: number, ranges: Ranges): Voicing[] {
    const out: Voicing[] = [];
    const allowed = new Set(chord.map((pc) => ((pc % 12) + 12) % 12));
    for (let bass = ranges.bass[0]; bass <= ranges.bass[1]; bass += 1) {
        if (!allowed.has(((bass % 12) + 12) % 12)) continue;
        for (let tenor = Math.max(ranges.tenor[0], bass + 1); tenor <= ranges.tenor[1]; tenor += 1) {
            if (!allowed.has(((tenor % 12) + 12) % 12)) continue;
            for (let alto = Math.max(ranges.alto[0], tenor + 1); alto <= ranges.alto[1]; alto += 1) {
                if (!allowed.has(((alto % 12) + 12) % 12)) continue;
                const low = Math.max(ranges.soprano[0], alto + 1);
                if (soprano >= 0) {
                    if (soprano < low || soprano > ranges.soprano[1]) continue;
                    if (!allowed.has(((soprano % 12) + 12) % 12)) continue;
                    out.push([bass, tenor, alto, soprano]);
                } else {
                    for (let s = low; s <= ranges.soprano[1]; s += 1) {
                        if (!allowed.has(((s % 12) + 12) % 12)) continue;
                        out.push([bass, tenor, alto, s]);
                    }
                }
            }
        }
    }
    return out;
}

function cost(u: Voicing, v: Voicing): number {
    let motion = 0;
    for (let voice = 0; voice < 4; voice += 1) {
        motion += Math.abs((v[voice] ?? 0) - (u[voice] ?? 0));
    }
    let parallel = 0;
    for (let a = 0; a < 4; a += 1) {
        for (let b = a + 1; b < 4; b += 1) {
            const da = (v[a] ?? 0) - (u[a] ?? 0);
            const db = (v[b] ?? 0) - (u[b] ?? 0);
            if (da === 0 || db === 0 || Math.sign(da) !== Math.sign(db)) continue;
            const before = Math.abs((u[a] ?? 0) - (u[b] ?? 0)) % 12;
            const after = Math.abs((v[a] ?? 0) - (v[b] ?? 0)) % 12;
            if ((before === 7 && after === 7) || (before === 0 && after === 0)) parallel += 10;
        }
    }
    let spacing = 0;
    if ((v[3] ?? 0) - (v[2] ?? 0) > 12) spacing += 2;
    if ((v[2] ?? 0) - (v[1] ?? 0) > 12) spacing += 2;
    if ((v[1] ?? 0) - (v[0] ?? 0) > 19) spacing += 1;
    return motion + parallel + spacing;
}

/** Independent oracle: try every voicing sequence. */
function brute(model: Model): number {
    const ranges: Ranges = {
        bass: model.ranges?.bass ?? [48, 60],
        tenor: model.ranges?.tenor ?? [52, 64],
        alto: model.ranges?.alto ?? [55, 67],
        soprano: model.ranges?.soprano ?? [60, 72],
    };
    if (model.chords.length === 0) {
        return 0;
    }
    const lists = model.chords.map((chord, t) => enumerate(chord, model.melody[t] ?? -1, ranges));
    let best = Infinity;
    const rec = (t: number, prev: Voicing | null, acc: number): void => {
        if (t === lists.length) {
            best = Math.min(best, acc);
            return;
        }
        for (const v of lists[t] ?? []) {
            rec(t + 1, v, acc + (prev ? cost(prev, v) : 0));
        }
    };
    rec(0, null, 0);
    return Number.isFinite(best) ? best : -1;
}

function answer(model: Model): number {
    const frames = collect(model);
    const last = frames[frames.length - 1];
    return Number(last?.meta["answer"]);
}

describe("FourPartHarmonizationDp", () => {
    const cases: Model[] = [
        mod.defaultInput as Model,
        { chords: [[0, 4, 7], [5, 9, 0]], melody: [64, 65] },
        { chords: [[0, 4, 7]], melody: [64] },
        { chords: [[0, 4, 7], [7, 11, 2], [0, 4, 7]], melody: [64, 62, 64] },
        {
            chords: [[0, 4, 7], [5, 9, 0]],
            melody: [64, 65],
            ranges: { bass: [48, 55], tenor: [55, 62], alto: [60, 67], soprano: [64, 72] },
        },
        { chords: [], melody: [] },
    ];

    it("matches exhaustive voicing-sequence enumeration", () => {
        for (const model of cases) {
            expect(answer(model)).toBeCloseTo(brute(model), 9);
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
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
