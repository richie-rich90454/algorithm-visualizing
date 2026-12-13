/**
 * water-filling-power-allocation.ts - Water-Filling Power Allocation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Several parallel Gaussian channels have different noise levels N_i and share
 * a total power P. The capacity sum_i log2(1 + p_i / N_i) is maximized by
 * pouring power like water into a vessel whose floor is the noise profile:
 *
 *   p_i = max(0, mu - N_i),  with mu chosen so that sum_i p_i = P.
 *
 * Channels noisier than the water level mu stay dry, and every wet channel
 * ends with the same signal-to-noise ratio mu / N_i - 1. Sorting the noise
 * ascending lets the active set be found in one sweep.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k log k) for k channels, dominated by the sort
 *   Space: O(k) for the order, powers, and frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per channel, in original order, labeled by noise or by power.
 *   - The channel being examined is YELLOW (comparing); wet channels are GREEN.
 *   - The water level is carried in meta and drawn in the description.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Channel {
    index: number;
    noise: number;
}

interface Task {
    noise: number[];
    power: number;
}

const DEFAULT_TASK: Task = { noise: [0.5, 1, 2, 4], power: 3 };

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const noise = Array.isArray(task.noise)
        ? task.noise
              .map((value) => Number(value))
              .filter((value) => Number.isFinite(value) && value > 0)
              .slice(0, 10)
              .map((value) => Math.max(1e-3, value))
        : [];
    const power = typeof task.power === "number" && Number.isFinite(task.power) ? Math.max(0, task.power) : DEFAULT_TASK.power;
    return {
        noise: noise.length > 0 ? noise : [...DEFAULT_TASK.noise],
        power,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { noise, power } = normalize(input);
    const k = noise.length;
    const order: Channel[] = noise.map((value, index) => ({ index, noise: value }));
    const powers: number[] = new Array<number>(k).fill(0);
    let activeCount = 0;
    let noiseSum = 0;
    let waterLevel = 0;
    let capacity = 0;
    let displayPowers = false;
    let current = -1;
    let stepNumber = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = noise.map((value, index) => {
            const shown = displayPowers ? (powers[index] ?? 0) : value;
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (displayPowers && (powers[index] ?? 0) > 0) state = "sorted";
            else if (!displayPowers && order.findIndex((channel) => channel.index === index) < activeCount) state = "active";
            return {
                id: `channel-${index}`,
                type: "bar" as const,
                label: displayPowers ? `p=${shown.toFixed(3)}` : `N=${shown.toFixed(3)}`,
                value: shown,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: shown,
                metadata: { index, noise: value, power: powers[index] ?? 0 },
            };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                noise: noise.slice(),
                order: order.map((channel) => channel.index),
                sortedNoise: order.map((channel) => Number(channel.noise.toFixed(6))),
                activeCount,
                noiseSum: Number(noiseSum.toFixed(6)),
                waterLevel: Number(waterLevel.toFixed(6)),
                powers: powers.map((value) => Number(value.toFixed(9))),
                allocated: Number(powers.reduce((sum, value) => sum + value, 0).toFixed(9)),
                capacity: Number(capacity.toFixed(9)),
                totalPower: power,
                ...extra,
            },
        };
    };

    yield frame(`Read ${k} channel noise level(s) and total power ${power}.`, 0);

    for (let i = 1; i < k; i += 1) {
        const value = order[i] as Channel;
        let j = i;
        yield frame(`Insert channel ${value.index} (noise ${value.noise}) into the sorted prefix.`, 1);
        while (j > 0 && (order[j - 1] as Channel).noise > (order[j] as Channel).noise) {
            const left = order[j - 1] as Channel;
            order[j - 1] = order[j] as Channel;
            order[j] = left;
            j -= 1;
        }
        if (j !== i) {
            yield frame(`Channel ${value.index} settles at sorted position ${j}; the order is now ${order.map((c) => c.index).join(", ")}.`, 1);
        }
    }

    yield frame(`Start with no active channels, a noise sum of zero, and no water poured.`, 2);

    for (const channel of order) {
        current = channel.index;
        yield frame(`Consider channel ${channel.index} with noise ${channel.noise}.`, 3, { candidate: channel.index });
        const tentative = (power + noiseSum + channel.noise) / (activeCount + 1);
        yield frame(
            `Tentatively add it: mu = (${power} + ${noiseSum} + ${channel.noise}) / ${activeCount + 1} = ${tentative.toFixed(6)}.`,
            4,
            { candidate: channel.index, tentative: Number(tentative.toFixed(6)) },
        );
        if (tentative > channel.noise) {
            activeCount += 1;
            noiseSum += channel.noise;
            waterLevel = tentative;
            yield frame(
                `mu = ${waterLevel.toFixed(6)} is above ${channel.noise}, so channel ${channel.index} stays active.`,
                5,
                { candidate: channel.index },
            );
        } else {
            if (activeCount === 0) waterLevel = tentative;
            yield frame(
                `mu = ${tentative.toFixed(6)} is not above ${channel.noise}; the remaining channels are noisier, so stop with water level ${waterLevel.toFixed(6)}.`,
                6,
                { candidate: channel.index },
            );
            break;
        }
    }

    current = -1;
    displayPowers = true;
    for (let index = 0; index < k; index += 1) {
        powers[index] = Math.max(0, waterLevel - (noise[index] as number));
        yield frame(
            `Allocate p = max(0, mu - N) = max(0, ${waterLevel.toFixed(6)} - ${noise[index]}) = ${(powers[index] ?? 0).toFixed(6)} to channel ${index}.`,
            7,
            { index },
        );
    }

    for (let index = 0; index < k; index += 1) {
        const p = powers[index] ?? 0;
        capacity += p > 0 ? Math.log2(1 + p / (noise[index] as number)) : 0;
    }
    yield frame(`Capacity = sum log2(1 + p / N) = ${capacity.toFixed(6)} bit(s) per channel use.`, 8);

    yield frame(
        `Done: water level ${waterLevel.toFixed(6)}, ${activeCount} active channel(s), ${powers.reduce((sum, value) => sum + value, 0).toFixed(6)} of ${power} power used.`,
        9,
        { capacity: Number(capacity.toFixed(9)) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the noise levels as the uneven floor of a container and the power budget as a fixed amount of water. Pouring water in, it settles at one flat level: deep (quiet) channels collect a lot, shallow (noisy) ones collect little, and the highest ones stay dry. That flat surface is the optimal allocation because it equalizes the marginal return of the last unit of power everywhere it is spent.",
        invariants: [
            "Every allocated power is nonnegative and the total equals the budget whenever the budget is not zero.",
            "For every active channel, noise plus power equals the water level.",
            "Every dry channel has noise at least the water level.",
            "The active set is a prefix of the channels sorted by increasing noise.",
        ],
        correctness:
            "The capacity is concave and increasing in each p_i, so the Karush-Kuhn-Tucker conditions are sufficient for a global maximum. They require 1/(N_i + p_i) to equal a common multiplier for active channels and to be at most that multiplier for dry ones, which is exactly N_i + p_i = mu with p_i >= 0 and mu <= N_i when p_i = 0. The sweep finds the largest prefix whose tentative level clears the next noise; because the noise is sorted, no later channel can be active, and the resulting mu satisfies the power constraint by construction.",
        complexityRationale:
            "Sorting k channels is O(k log k), the activation sweep touches each channel once, and the allocation pass is O(k). The bars, order, and powers are O(k) in total.",
        uses: [
            "Power allocation across DSL and OFDM subchannels",
            "Capacity analysis of parallel Gaussian channels",
            "Resource allocation in wireless and sensor networks",
        ],
        references: [
            "T. Cover and J. Thomas, Elements of Information Theory, Chapter 10",
            "D. Tse and P. Viswanath, Fundamentals of Wireless Communication",
            "R. Gallager, Information Theory and Reliable Communication",
        ],
        workedExample:
            "With noise 0.5, 1, 2, 4 and power 3, the water level climbs to 2.1667 after the three quietest channels are added; adding the noise-4 channel would lower it to 2.625, below 4, so that channel stays dry. The powers are 1.6667, 1.1667, 0.1667, and 0, summing to 3, and the capacity is about 3.346 bits.",
    },
    id: "water-filling-power-allocation",
    name: "Water-Filling Power Allocation",
    category: "information-theory",
    complexity: { time: "O(k log k)", space: "O(k)" },
    defaultInput: { noise: [...DEFAULT_TASK.noise], power: DEFAULT_TASK.power },
    visualType: "array",
    run,
    pseudocode: [
        "read the noise levels and the total power",
        "sort the channels by increasing noise",
        "start with no active channels and a running noise sum",
        "for each channel in sorted order",
        "tentatively add it: mu <- (P + sum + N) / (active + 1)",
        "if mu is above this channel's noise, keep it active and continue",
        "otherwise stop: the water level is mu",
        "allocate p <- max(0, mu - N) to every channel",
        "capacity <- sum log2(1 + p / N)",
        "done: report the water level, the powers, and the capacity",
    ],
};

export default module;
