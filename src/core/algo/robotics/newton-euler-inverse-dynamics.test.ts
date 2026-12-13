/**
 * newton-euler-inverse-dynamics.test.ts - Independent energy oracle: static
 * torques against the numerical gradient of potential energy, and joint power
 * against the time derivative of kinetic plus potential energy.
 */

import { describe, expect, it } from "vitest";
import mod from "./newton-euler-inverse-dynamics";
import type { VisualFrame } from "@/types";

interface Link {
    length: number;
    com: number;
    mass: number;
    inertia: number;
}

interface Input {
    links: Link[];
    q: number[];
    qd: number[];
    qdd: number[];
    gravity: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function kinematics(links: Link[], q: number[]): { joint: Array<[number, number]>; com: Array<[number, number]>; phi: number[] } {
    const joint: Array<[number, number]> = [[0, 0]];
    const com: Array<[number, number]> = [];
    const phi: number[] = [];
    let angle = 0;
    for (let i = 0; i < links.length; i += 1) {
        const link = links[i] as Link;
        angle += q[i] as number;
        phi.push(angle);
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        const base = joint[i] as [number, number];
        com.push([base[0] + link.com * ux, base[1] + link.com * uy]);
        joint.push([base[0] + link.length * ux, base[1] + link.length * uy]);
    }
    return { joint, com, phi };
}

function potential(links: Link[], q: number[], gravity: number): number {
    const { com } = kinematics(links, q);
    return com.reduce((sum, point, i) => sum + (links[i] as Link).mass * gravity * point[1], 0);
}

function kinetic(links: Link[], q: number[], qd: number[]): number {
    const { joint, com, phi } = kinematics(links, q);
    let velocityJoint: [number, number] = [0, 0];
    let omega = 0;
    let total = 0;
    for (let i = 0; i < links.length; i += 1) {
        const link = links[i] as Link;
        omega += qd[i] as number;
        const ux = Math.cos(phi[i] as number);
        const uy = Math.sin(phi[i] as number);
        const vcom: [number, number] = [
            velocityJoint[0] - omega * link.com * uy,
            velocityJoint[1] + omega * link.com * ux,
        ];
        total += 0.5 * link.mass * (vcom[0] * vcom[0] + vcom[1] * vcom[1]) + 0.5 * link.inertia * omega * omega;
        velocityJoint = [
            velocityJoint[0] - omega * link.length * uy,
            velocityJoint[1] + omega * link.length * ux,
        ];
    }
    void joint;
    void com;
    return total;
}

function finalTorques(input: Input): number[] {
    return collect(input).at(-1)!.meta["torques"] as number[];
}

describe("Newton-Euler Inverse Dynamics", () => {
    const input = mod.defaultInput as Input;

    it("matches the numerical gradient of potential energy when held still", () => {
        const q = input.q.map((angle) => (angle * Math.PI) / 180);
        const torques = finalTorques({ ...input, q: input.q, qd: input.qd.map(() => 0), qdd: input.qdd.map(() => 0) });
        const epsilon = 1e-5;
        for (let i = 0; i < input.links.length; i += 1) {
            const plus = [...q];
            const minus = [...q];
            plus[i] = (plus[i] as number) + epsilon;
            minus[i] = (minus[i] as number) - epsilon;
            const gradient =
                (potential(input.links, plus, input.gravity) - potential(input.links, minus, input.gravity)) /
                (2 * epsilon);
            expect(torques[i]).toBeCloseTo(gradient, 4);
        }
    });

    it("delivers exactly the power that kinetic plus potential energy gains", () => {
        const q = input.q.map((angle) => (angle * Math.PI) / 180);
        const torques = finalTorques(input);
        const power = torques.reduce((sum, torque, i) => sum + torque * (input.qd[i] as number), 0);
        const h = 1e-6;
        const energy = (sign: number): number => {
            const shiftedQ = q.map((angle, i) => angle + sign * h * (input.qd[i] as number));
            const shiftedQd = input.qd.map((rate, i) => rate + sign * h * (input.qdd[i] as number));
            return kinetic(input.links, shiftedQ, shiftedQd) + potential(input.links, shiftedQ, input.gravity);
        };
        const derivative = (energy(1) - energy(-1)) / (2 * h);
        expect(derivative).toBeCloseTo(power, 2);
    });

        it("gives zero torque when nothing moves and gravity is off", () => {
        const torques = finalTorques({
            ...input,
            qd: input.qd.map(() => 0),
            qdd: input.qdd.map(() => 0),
            gravity: 0,
        });
        torques.forEach((torque) => expect(Math.abs(torque)).toBeLessThan(1e-9));
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
