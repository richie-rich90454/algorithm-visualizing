/**
 * ac3-arc-consistency.test.ts – Minimum viable test for AC-3 Arc Consistency.
 */

import { describe, expect, it } from "vitest";
import ac3ArcConsistency from "./ac3-arc-consistency";

/** Independent fixpoint: revise every arc until a full pass changes nothing. */
function bruteForce(domains: Record<string, number[]>): Record<string, number[]> {
    const result: Record<string, number[]> = {};
    for (const [variable, values] of Object.entries(domains)) result[variable] = [...values];
    const arcs: Array<[string, string]> = [];
    for (const [u, v] of [
        ["X", "Y"],
        ["Y", "Z"],
    ] as Array<[string, string]>) {
        arcs.push([u, v], [v, u]);
    }
    let changed = true;
    while (changed) {
        changed = false;
        for (const [xi, xj] of arcs) {
            const kept = (result[xi] ?? []).filter((a) => (result[xj] ?? []).some((b) => b !== a));
            if (kept.length !== (result[xi] ?? []).length) {
                result[xi] = kept;
                changed = true;
                if (kept.length === 0) return result;
            }
        }
    }
    return result;
}

function finalDomains(frames: ReturnType<typeof collect>): Record<string, number[]> {
    const result: Record<string, number[]> = {};
    for (const entity of frames[frames.length - 1]?.entities ?? []) {
        const variable = String(entity.metadata.variable);
        const raw = String(entity.metadata.domain);
        result[variable] = raw === "" ? [] : raw.split(",").map(Number);
    }
    return result;
}

function collect(input: unknown) {
    return [...ac3ArcConsistency.run(input)];
}

describe("Ac3ArcConsistency", () => {
    it("yields at least one frame", () => {
        const generator = ac3ArcConsistency.run(ac3ArcConsistency.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = ac3ArcConsistency.run(ac3ArcConsistency.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a brute-force arc-consistency fixpoint", () => {
        const cases: Array<Record<string, number[]>> = [
            { X: [1, 2], Y: [1], Z: [1, 2] },
            { X: [1, 2, 3], Y: [1, 2, 3], Z: [1, 2, 3] },
            { X: [1], Y: [1], Z: [2] },
            { X: [2, 4], Y: [1, 2, 3], Z: [3, 4] },
        ];
        for (const domains of cases) {
            expect(finalDomains(collect({ domains }))).toEqual(bruteForce(domains));
        }
    });
});
