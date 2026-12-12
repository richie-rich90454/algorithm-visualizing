/**
 * axelrod-cultural-dissemination.test.ts – Independent replay oracle,
 * monotonicity invariants, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./axelrod-cultural-dissemination";
import type { VisualFrame } from "@/types";

type AxelrodInput = {
    graph: Record<string, string[]>;
    cultures: Record<string, number[]>;
    traits: number;
    threshold: number;
    maxSteps: number;
    seed: number;
};

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Independent replay of the published update rule. */
function replay(input: AxelrodInput): { cultures: Record<string, string>; steps: number } {
    const ids = Object.keys(input.graph).sort();
    const culture: Record<string, number[]> = {};
    let featureCount = 0;
    for (const id of ids) {
        culture[id] = (input.cultures[id] ?? [0]).slice();
        featureCount = Math.max(featureCount, (culture[id] as number[]).length);
    }
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const u of ids) {
        for (const v of [...(input.graph[u] ?? [])].sort()) {
            if (u >= v || !culture[v]) continue;
            const key = [u, v].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            pairs.push([u, v]);
        }
    }
    const similarity = (a: string, b: string): number => {
        let shared = 0;
        for (let f = 0; f < featureCount; f += 1)
            if ((culture[a] ?? [])[f] === (culture[b] ?? [])[f]) shared += 1;
        return shared;
    };
    const same = (a: string, b: string): boolean =>
        (culture[a] ?? []).join() === (culture[b] ?? []).join();
    const active = (): number =>
        pairs.filter(([u, v]) => similarity(u, v) >= input.threshold && !same(u, v)).length;
    const rng = mulberry32(input.seed);
    let steps = 0;
    while (steps < input.maxSteps && active() > 0) {
        const [u, v] = pairs[Math.floor(rng() * pairs.length)] as [string, string];
        if (similarity(u, v) >= input.threshold) {
            const differing: number[] = [];
            for (let f = 0; f < featureCount; f += 1)
                if ((culture[u] ?? [])[f] !== (culture[v] ?? [])[f]) differing.push(f);
            if (differing.length > 0) {
                const feature = differing[Math.floor(rng() * differing.length)] as number;
                (culture[u] as number[])[feature] = (culture[v] as number[])[feature] as number;
            }
        }
        steps += 1;
    }
    return {
        cultures: Object.fromEntries(ids.map((id) => [id, (culture[id] ?? []).join("")])),
        steps,
    };
}

describe("Axelrod Cultural Dissemination", () => {
    it("matches the independent replay on the default input", () => {
        const input = mod.defaultInput as AxelrodInput;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = replay(input);
        const last = frames[frames.length - 1]?.meta;
        expect(last?.["cultures"]).toEqual(expected.cultures);
        expect(last?.["distinct"]).toBe(new Set(Object.values(expected.cultures)).size);
    });

    it("never increases the number of distinct cultures", () => {
        const frames = [...mod.run(mod.defaultInput)];
        let previous = Number.POSITIVE_INFINITY;
        for (const frame of frames) {
            const current = Number(frame.meta["distinct"]);
            expect(current).toBeLessThanOrEqual(previous);
            previous = current;
        }
    });

    it("only counts a copy when similarity actually rises", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            if (frame.meta["changed"] === true) {
                expect(Number(frame.meta["similarity"])).toBeGreaterThanOrEqual(
                    Number((mod.defaultInput as AxelrodInput).threshold),
                );
            }
        }
    });

    it("references every pseudocode line on the default input", () => {
        const referenced = new Set(
            [...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first.map((frame) => frame.meta))).toBe(
            JSON.stringify(second.map((frame) => frame.meta)),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
