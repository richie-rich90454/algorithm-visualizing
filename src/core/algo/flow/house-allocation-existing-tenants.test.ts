/**
 * house-allocation-existing-tenants.test.ts – Pareto-efficiency and
 * individual-rationality oracles, serial-dictatorship cross-check, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./house-allocation-existing-tenants";
import type { VisualFrame } from "@/types";

interface Task {
    agents: string[];
    houses: string[];
    owners: Record<string, string | null>;
    preferences: Record<string, string[]>;
}

const input = mod.defaultInput as Task;
const frames = (task: Task = input): VisualFrame[] => [...mod.run(task)];

function finalAssignment(list: VisualFrame[]): Map<string, string> {
    const last = list[list.length - 1] as VisualFrame;
    const out = new Map<string, string>();
    for (const entry of String(last.meta.assignment).split(",").filter(Boolean)) {
        const [agent, house] = entry.split(":");
        out.set(agent as string, house as string);
    }
    return out;
}

function rank(task: Task, agent: string, house: string | undefined): number {
    if (house === undefined) {
        return Infinity;
    }
    const index = (task.preferences[agent] ?? []).indexOf(house);
    return index === -1 ? Infinity : index;
}

/** True when some injective assignment makes everyone weakly better and one strictly better. */
function paretoDominated(task: Task, assignment: Map<string, string>): boolean {
    const currentRank = new Map(task.agents.map((agent) => [agent, rank(task, agent, assignment.get(agent))]));
    let dominated = false;
    const used = new Set<string>();
    const candidate = new Map<string, string>();

    const check = (): void => {
        let allWeak = true;
        let someStrict = false;
        for (const agent of task.agents) {
            const before = currentRank.get(agent) as number;
            const after = rank(task, agent, candidate.get(agent));
            if (after > before) {
                allWeak = false;
                break;
            }
            if (after < before) {
                someStrict = true;
            }
        }
        if (allWeak && someStrict) {
            dominated = true;
        }
    };

    const assign = (index: number): void => {
        if (dominated) {
            return;
        }
        if (index === task.agents.length) {
            check();
            return;
        }
        const agent = task.agents[index] as string;
        for (const house of task.houses) {
            if (used.has(house)) {
                continue;
            }
            used.add(house);
            candidate.set(agent, house);
            assign(index + 1);
            candidate.delete(agent);
            used.delete(house);
        }
        assign(index + 1);
    };
    assign(0);
    return dominated;
}

describe("House Allocation with Existing Tenants", () => {
    const list = frames();
    const assignment = finalAssignment(list);

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("assigns distinct houses and satisfies individual rationality", () => {
        expect(assignment.size).toBe(input.agents.length);
        expect(new Set(assignment.values()).size).toBe(assignment.size);
        for (const agent of input.agents) {
            const owned = input.houses.find((house) => input.owners[house] === agent);
            if (owned) {
                expect(rank(input, agent, assignment.get(agent))).toBeLessThanOrEqual(
                    rank(input, agent, owned),
                );
            }
        }
    });

    it("is Pareto efficient by exhaustive comparison", () => {
        expect(paretoDominated(input, assignment)).toBe(false);
    });

    it("reduces to serial dictatorship when there are no existing tenants", () => {
        const vacant: Task = {
            ...input,
            owners: Object.fromEntries(input.houses.map((house) => [house, null])),
        };
        const remaining = new Set(vacant.houses);
        const expected = new Map<string, string>();
        for (const agent of vacant.agents) {
            const pick = (vacant.preferences[agent] ?? []).find((house) => remaining.has(house));
            if (pick) {
                expected.set(agent, pick);
                remaining.delete(pick);
            }
        }
        expect(finalAssignment(frames(vacant))).toEqual(expected);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(list));
        expect(list.length).toBeGreaterThan(1);
    });
});
