/**
 * boston-mechanism.test.ts – Independent round-by-round oracle and properties.
 */

import { describe, expect, it } from "vitest";
import mod from "./boston-mechanism";

interface BostonInput {
    students: string[];
    schools: string[];
    capacities: number[];
    studentPrefs: string[][];
    schoolPriorities: string[][];
}

/** Independent oracle: plain queues, no shared code with the module. */
function oracle(input: BostonInput): Record<string, string> {
    const seats = new Map(input.schools.map((school, index) => [school, input.capacities[index] ?? 0]));
    const result: Record<string, string> = {};
    const choice = new Map(input.students.map((student) => [student, 0]));
    const waiting = [...input.students];
    while (waiting.length > 0) {
        const proposals = new Map<string, string[]>();
        for (const student of waiting) {
            const index = input.students.indexOf(student);
            const rank = choice.get(student) ?? 0;
            const school = input.studentPrefs[index]?.[rank];
            if (!school) {
                continue;
            }
            proposals.set(school, [...(proposals.get(school) ?? []), student]);
        }
        if (proposals.size === 0) {
            break;
        }
        const rejected: string[] = [];
        for (const [school, applicants] of proposals) {
            const schoolIndex = input.schools.indexOf(school);
            const priority = input.schoolPriorities[schoolIndex] ?? [];
            const ranked = [...applicants].sort(
                (a, b) => priority.indexOf(a) - priority.indexOf(b),
            );
            const free = seats.get(school) ?? 0;
            ranked.slice(0, free).forEach((student) => {
                result[student] = school;
            });
            seats.set(school, Math.max(0, free - ranked.length));
            rejected.push(...ranked.slice(free));
        }
        waiting.length = 0;
        for (const student of rejected) {
            choice.set(student, (choice.get(student) ?? 0) + 1);
        }
        waiting.push(...rejected);
    }
    return result;
}

describe("Boston Mechanism", () => {
    it("matches the independent oracle on the default input", () => {
        const input = mod.defaultInput as BostonInput;
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]?.meta["assignments"] as string[];
        const actual = Object.fromEntries(meta.map((entry) => entry.split("-") as [string, string]));
        expect(actual).toEqual(oracle(input));
    });

    it("never exceeds capacity and only assigns ranked schools", () => {
        const input = mod.defaultInput as BostonInput;
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]?.meta["assignments"] as string[];
        const used = new Map<string, number>();
        for (const entry of meta) {
            const [student, school] = entry.split("-") as [string, string];
            used.set(school, (used.get(school) ?? 0) + 1);
            const index = input.students.indexOf(student);
            expect(input.studentPrefs[index]).toContain(school);
        }
        input.schools.forEach((school, index) => {
            expect(used.get(school) ?? 0).toBeLessThanOrEqual(input.capacities[index] ?? 0);
        });
    });

    it("matches the oracle on generated instances", () => {
        let seed = 424242;
        const random = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const studentCount = 3 + Math.floor(random() * 5);
            const schoolCount = 2 + Math.floor(random() * 3);
            const students = Array.from({ length: studentCount }, (_, i) => `s${i}`);
            const schools = Array.from({ length: schoolCount }, (_, i) => `S${i}`);
            const capacities = schools.map(() => 1 + Math.floor(random() * 2));
            const shuffle = (list: string[]): string[] =>
                [...list].sort(() => random() - 0.5);
            const studentPrefs = students.map(() => shuffle(schools));
            const schoolPriorities = schools.map(() => shuffle(students));
            const input: BostonInput = {
                students,
                schools,
                capacities,
                studentPrefs,
                schoolPriorities,
            };
            const frames = [...mod.run(input)];
            const meta = frames[frames.length - 1]?.meta["assignments"] as string[];
            const actual = Object.fromEntries(
                meta.map((entry) => entry.split("-") as [string, string]),
            );
            expect(actual, `trial ${trial}`).toEqual(oracle(input));
        }
    });

    it("emits well-formed frames that use every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const pseudo = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudo.length);
            used.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(pseudo.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
