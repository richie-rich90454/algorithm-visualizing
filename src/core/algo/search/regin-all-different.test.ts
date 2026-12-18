/**
 * regin-all-different.test.ts – Companion test for Régin's filtering.
 *
 * The oracle enumerates every all-different assignment of the domains, so it
 * knows exactly which values are supported. Generalized arc consistency means
 * the module's final domains must equal those sets, and no pruned value may
 * be supported.
 */

import { describe, expect, it } from "vitest";
import mod from "./regin-all-different";

type Domains = Record<string, number[]>;

function bruteForce(domains: Domains) {
    const names = Object.keys(domains);
    const supported = new Map<string, Set<number>>(names.map((name) => [name, new Set<number>()]));
    let solutions = 0;

    const walk = (index: number, used: Set<number>, picked: number[]): void => {
        if (index === names.length) {
            solutions += 1;
            picked.forEach((value, position) => {
                supported.get(names[position] as string)?.add(value);
            });
            return;
        }
        for (const value of domains[names[index] as string] ?? []) {
            if (used.has(value)) continue;
            used.add(value);
            picked.push(value);
            walk(index + 1, used, picked);
            picked.pop();
            used.delete(value);
        }
    };

    walk(0, new Set<number>(), []);
    return { solutions, supported };
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalDomains(frames: ReturnType<typeof collect>): Domains {
    const last = frames[frames.length - 1];
    const result: Domains = {};
    for (const entity of last?.entities ?? []) {
        if (entity.metadata.kind !== "variable") continue;
        const name = String(entity.value);
        const raw = String(entity.metadata.domain ?? "");
        result[name] = raw.length === 0 ? [] : raw.split(",").map(Number);
    }
    return result;
}

describe("ReginAllDifferent", () => {
    const domains = (mod.defaultInput as { domains: Domains }).domains;

    it("reaches exactly the brute-force supported domains", () => {
        const { solutions, supported } = bruteForce(domains);
        expect(solutions).toBeGreaterThan(0);

        const frames = collect(mod.defaultInput);
        const result = finalDomains(frames);
        for (const [name, values] of Object.entries(supported)) {
            expect([...(result[name] ?? [])].sort((a, b) => a - b)).toEqual(
                [...values].sort((a, b) => a - b),
            );
        }

        for (const frame of frames) {
            if (frame.codeLineNumber !== 6) continue;
            const name = String(frame.meta.variable);
            const value = Number(frame.meta.value);
            expect(supported.get(name)?.has(value) ?? false).toBe(false);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);

            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("detects an inconsistent instance and terminates deterministically", () => {
        const bad: Domains = { X: [1], Y: [1] };
        const badFrames = collect({ domains: bad });
        expect(badFrames.length).toBeGreaterThan(0);
        expect(badFrames.some((frame) => frame.meta.consistent === false)).toBe(true);
        expect(badFrames.length).toBeLessThan(100);

        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
        expect(JSON.stringify(collect({ domains: bad }))).toBe(
            JSON.stringify(collect({ domains: bad })),
        );
    });

    it("matches brute force on random small instances", () => {
        let seed = 0x9e3779b9;
        const random = (): number => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        const names = ["X", "Y", "Z", "W"];

        for (let trial = 0; trial < 30; trial += 1) {
            const variableCount = 2 + Math.floor(random() * 3);
            const valueCount = 1 + Math.floor(random() * 4);
            const instance: Domains = {};
            for (let v = 0; v < variableCount; v += 1) {
                const domain: number[] = [];
                for (let value = 1; value <= valueCount; value += 1) {
                    if (random() < 0.6) domain.push(value);
                }
                if (domain.length === 0) domain.push(1 + Math.floor(random() * valueCount));
                instance[names[v] as string] = domain;
            }

            const { solutions, supported } = bruteForce(instance);
            const frames = collect({ domains: instance });
            expect(frames.length).toBeGreaterThan(0);
            expect(frames.length).toBeLessThan(200);

            if (solutions > 0) {
                const result = finalDomains(frames);
                for (const [name, values] of Object.entries(supported)) {
                    expect([...(result[name] ?? [])].sort((a, b) => a - b)).toEqual(
                        [...values].sort((a, b) => a - b),
                    );
                }
            } else {
                expect(frames.some((frame) => frame.meta.consistent === false)).toBe(true);
            }
        }
    });
});
