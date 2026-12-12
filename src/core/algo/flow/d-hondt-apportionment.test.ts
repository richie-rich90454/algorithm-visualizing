/**
 * d-hondt-apportionment.test.ts – Largest-averages oracle and quota properties.
 */

import { describe, expect, it } from "vitest";
import mod from "./d-hondt-apportionment";

interface ApportionmentInput {
    parties: string[];
    votes: number[];
    seats: number;
}

/** Independent oracle: rank every average v / k and take the top seats. */
function oracle(input: ApportionmentInput): number[] {
    const averages: Array<{ party: number; value: number }> = [];
    input.votes.forEach((vote, party) => {
        for (let k = 1; k <= input.seats; k += 1) {
            averages.push({ party, value: vote / k });
        }
    });
    averages.sort((a, b) => b.value - a.value || a.party - b.party);
    const seats = input.parties.map(() => 0);
    for (let i = 0; i < input.seats; i += 1) {
        const entry = averages[i];
        if (entry) {
            seats[entry.party] = (seats[entry.party] ?? 0) + 1;
        }
    }
    return seats;
}

function finalSeats(input: ApportionmentInput): number[] {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta["seats"] as number[];
}

describe("D'Hondt Apportionment", () => {
    it("matches the largest-averages oracle on the default input", () => {
        expect(finalSeats(mod.defaultInput as ApportionmentInput)).toEqual(
            oracle(mod.defaultInput as ApportionmentInput),
        );
    });

    it("matches the oracle on generated instances", () => {
        let seed = 2024;
        const random = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const parties = ["A", "B", "C", "D", "E"].slice(0, 2 + Math.floor(random() * 4));
            const votes = parties.map(() => 1 + Math.floor(random() * 500));
            const seats = 1 + Math.floor(random() * 30);
            const input = { parties, votes, seats };
            expect(finalSeats(input), `trial ${trial}`).toEqual(oracle(input));
        }
    });

    it("awards every seat and respects lower quota", () => {
        for (let seats = 1; seats <= 20; seats += 1) {
            const input: ApportionmentInput = { parties: ["A", "B", "C"], votes: [50, 30, 20], seats };
            const result = finalSeats(input);
            expect(result.reduce((a, b) => a + b, 0)).toBe(seats);
            const total = input.votes.reduce((a, b) => a + b, 0);
            input.votes.forEach((vote, index) => {
                expect(result[index] ?? 0).toBeGreaterThanOrEqual(
                    Math.floor((vote * seats) / total),
                );
            });
        }
    });

    it("breaks ties toward the earlier party deterministically", () => {
        expect(finalSeats({ parties: ["A", "B"], votes: [10, 10], seats: 3 })).toEqual([2, 1]);
    });

    it("emits well-formed frames that use every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const pseudo = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudo.length);
            used.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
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
