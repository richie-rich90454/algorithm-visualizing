import { describe, expect, it } from "vitest";
import mod from "./stress-majorization-layout";

function frames(input: unknown) {
    return [...mod.run(input)];
}

const graph = { A: ["B", "C"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["B", "C"] };

describe("Stress Majorization Layout", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("point");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        }
        expect(all.at(-1)?.description).toContain("Done");
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(seen.has(i)).toBe(true);
    });

    it("never increases the stress", () => {
        const stresses = frames(mod.defaultInput).map((f) => f.meta.stress as number);
        for (let i = 1; i < stresses.length; i += 1) {
            expect(stresses[i]!).toBeLessThanOrEqual(stresses[i - 1]! + 1e-9);
        }
        expect(stresses.at(-1)!).toBeLessThan(stresses[0]!);
    });

    it("matches an independent stress oracle on the final drawing", () => {
        const all = frames(mod.defaultInput);
        const last = all.at(-1)!;
        const labels = last.entities.map((e) => e.label).sort();
        const index = new Map(labels.map((l, i) => [l, i]));
        const n = labels.length;
        const dist = labels.map(() => labels.map(() => Infinity));
        for (let i = 0; i < n; i += 1) dist[i]![i] = 0;
        for (const [u, list] of Object.entries(graph)) {
            for (const v of list) {
                const i = index.get(u)!;
                const j = index.get(v)!;
                dist[i]![j] = 1;
                dist[j]![i] = 1;
            }
        }
        for (let k = 0; k < n; k += 1) {
            for (let i = 0; i < n; i += 1) {
                for (let j = 0; j < n; j += 1) {
                    if (dist[i]![k]! + dist[k]![j]! < dist[i]![j]!)
                        dist[i]![j] = dist[i]![k]! + dist[k]![j]!;
                }
            }
        }
        let maxFinite = 1;
        for (const row of dist)
            for (const d of row) if (Number.isFinite(d)) maxFinite = Math.max(maxFinite, d);
        const L0 = last.meta.idealLength as number;
        const pos = new Map(last.entities.map((e) => [e.label, { x: e.x, y: e.y }]));
        let stress = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                const d = Number.isFinite(dist[i]![j]!) ? dist[i]![j]! : maxFinite + 1;
                const ideal = L0 * d;
                const w = 1 / (ideal * ideal);
                const a = pos.get(labels[i]!)!;
                const b = pos.get(labels[j]!)!;
                const diff = Math.hypot(a.x - b.x, a.y - b.y) - ideal;
                stress += w * diff * diff;
            }
        }
        expect(last.meta.stress as number).toBeCloseTo(stress, 4);
    });

    it("is deterministic", () => {
        const a = frames(mod.defaultInput);
        const b = frames(mod.defaultInput);
        expect(a.map((f) => f.description)).toEqual(b.map((f) => f.description));
        expect(a.at(-1)?.entities).toEqual(b.at(-1)?.entities);
    });
});
