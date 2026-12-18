/**
 * myerson-optimal-auction.ts - Myerson Optimal Auction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Myerson's theorem says the revenue-maximizing auction for one item with
 * independent private values allocates to the bidder with the highest positive
 * virtual value phi(v) = v - (1 - F(v)) / f(v), where F is the cumulative
 * distribution and f the point probability. The winner pays the smallest value
 * whose virtual value beats every other bidder, which is exactly the critical
 * value that keeps the auction incentive compatible. A reserve appears when
 * every virtual value is non-positive.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(profiles * bidders) with profiles the product of the value counts
 *   Space: O(bidders * values) for the distribution and virtual value tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is a bidder; each cell shows a value and its virtual value.
 *   - The current profile's values are yellow and the winner is green.
 *   - The summary row reports the winner, payment, probability, and revenue.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Bidder {
    name: string;
    values: number[];
    probs: number[];
    cdf: number[];
    phi: number[];
}

function normalize(
    raw: Array<{ name?: string; values?: number[]; weights?: number[] }> | undefined,
): Bidder[] {
    const source =
        Array.isArray(raw) && raw.length > 0
            ? raw.slice(0, 3)
            : [
                  { name: "A", values: [1, 2, 3], weights: [1, 1, 1] },
                  { name: "B", values: [1, 2, 3, 4, 5], weights: [1, 1, 1, 1, 1] },
              ];
    return source.map((item, bidderIndex) => {
        const values: number[] = [];
        const weights: number[] = [];
        const rawValues =
            Array.isArray(item?.values) && item.values.length > 0 ? item.values.slice(0, 6) : [1];
        rawValues.forEach((value, index) => {
            const v =
                typeof value === "number" && Number.isFinite(value) && value > 0
                    ? value
                    : index + 1;
            const w =
                Array.isArray(item?.weights) &&
                typeof item.weights[index] === "number" &&
                item.weights[index]! > 0
                    ? item.weights[index]!
                    : 1;
            const existing = values.indexOf(v);
            if (existing >= 0) weights[existing] = weights[existing]! + w;
            else {
                values.push(v);
                weights.push(w);
            }
        });
        const order = values.map((_, index) => index).sort((a, b) => values[a]! - values[b]!);
        const sortedValues = order.map((index) => values[index]!);
        const sortedWeights = order.map((index) => weights[index]!);
        const total = sortedWeights.reduce((sum, w) => sum + w, 0);
        const probs = sortedWeights.map((w) => w / total);
        const cdf: number[] = [];
        let cumulative = 0;
        for (const p of probs) {
            cumulative += p;
            cdf.push(cumulative);
        }
        const phi = sortedValues.map((v, index) => {
            const p = probs[index]!;
            const F = cdf[index]!;
            return v - (1 - F) / p;
        });
        return {
            name:
                typeof item?.name === "string" && item.name.length > 0
                    ? item.name
                    : `Bidder ${bidderIndex + 1}`,
            values: sortedValues,
            probs,
            cdf,
            phi,
        };
    });
}

function makeCells(
    bidders: Bidder[],
    active: number[],
    winner: number,
    payment: number,
    revenue: number,
    probability: number,
    profileProb: number,
): VisualEntity[] {
    const rows = bidders.length + 1;
    const cols = Math.max(4, ...bidders.map((bidder) => bidder.values.length));
    const cells: VisualEntity[] = [];
    bidders.forEach((bidder, b) => {
        bidder.values.forEach((value, index) => {
            const isActive = active[b] === index;
            let state: EntityState = "idle";
            if (b === winner && isActive) state = "sorted";
            else if (isActive) state = "active";
            cells.push({
                id: `v-${b}-${index}`,
                type: "cell",
                label: `${value}:${bidder.phi[index]!.toFixed(2)}`,
                value: bidder.phi[index]!,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: b,
                    col: index,
                    role: "virtual",
                    bidder: b,
                    valueIndex: index,
                    value,
                },
            });
        });
    });
    const summary = [
        { label: winner < 0 ? "none" : bidders[winner]!.name, value: winner, role: "winner" },
        { label: `pay ${payment}`, value: payment, role: "payment" },
        { label: `p ${profileProb.toFixed(4)}`, value: profileProb, role: "probability" },
        { label: `rev ${revenue.toFixed(4)}`, value: revenue, role: "revenue" },
    ];
    summary.forEach((item, col) => {
        cells.push({
            id: `summary-${col}`,
            type: "cell",
            label: item.label,
            value: item.value,
            state: col === 0 ? "pivot" : "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: bidders.length, col, role: item.role, probability },
        });
    });
    return cells.map((cell) => ({ ...cell, metadata: { ...cell.metadata, rows, cols } }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            bidders?: Array<{ name?: string; values?: number[]; weights?: number[] }>;
        } | null) ?? {};
    const bidders = normalize(task.bidders);
    const cols = Math.max(4, ...bidders.map((bidder) => bidder.values.length));
    const rows = bidders.length + 1;

    const active: number[] = bidders.map(() => -1);
    let winner = -1;
    let payment = 0;
    let revenue = 0;
    let profileProb = 0;
    let profileIndex = 0;
    const profileCount = bidders.reduce((product, bidder) => product * bidder.values.length, 1);

    let step = 0;
    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(bidders, active, winner, payment, revenue, profileProb, profileProb),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows,
            cols,
            bidders: bidders.map((bidder) => bidder.name),
            values: bidders.map((bidder) => [...bidder.values]),
            phi: bidders.map((bidder) => [...bidder.phi]),
            profile: [...active.map((index, b) => (index >= 0 ? bidders[b]!.values[index]! : 0))],
            profileIndex,
            profileCount,
            winner,
            payment,
            revenue,
            profileProbability: profileProb,
            done: false,
            ...extra,
        },
    });

    yield snap(`Read ${bidders.length} bidder distribution(s).`, 0);

    for (const bidder of bidders) {
        yield snap(
            `${bidder.name}: probabilities ${bidder.probs.map((p) => p.toFixed(3)).join(", ")} and cumulative ${bidder.cdf.map((F) => F.toFixed(3)).join(", ")}.`,
            1,
            { bidder: bidder.name },
        );
    }
    for (const bidder of bidders) {
        yield snap(
            `${bidder.name}: virtual values ${bidder.phi.map((value) => value.toFixed(3)).join(", ")}.`,
            2,
            { bidder: bidder.name },
        );
    }

    const indices = bidders.map(() => 0);
    /** Highest positive virtual value, with ties to the higher bid then the lower index. */
    const winnerOf = (profile: number[]): number => {
        const phiProfile = bidders.map((bidder, b) => bidder.phi[profile[b]!]!);
        if (Math.max(...phiProfile) < 0) return -1;
        let best = 0;
        for (let b = 1; b < bidders.length; b += 1) {
            const higherPhi = phiProfile[b]! > phiProfile[best]! + 1e-12;
            const tie = Math.abs(phiProfile[b]! - phiProfile[best]!) <= 1e-12;
            const higherValue =
                bidders[b]!.values[profile[b]!]! > bidders[best]!.values[profile[best]!]!;
            if (higherPhi || (tie && higherValue)) best = b;
        }
        return phiProfile[best]! < 0 ? -1 : best;
    };
    yield snap(`Enumerate every profile of values, one per bidder (${profileCount} in total).`, 3);
    for (let profile = 0; profile < profileCount; profile += 1) {
        profileIndex = profile;
        active.splice(0, active.length, ...indices);
        const phiProfile = bidders.map((bidder, b) => bidder.phi[indices[b]!]!);
        const probability = bidders.reduce(
            (product, bidder, b) => product * bidder.probs[indices[b]!]!,
            1,
        );
        profileProb = probability;

        winner = winnerOf(indices);
        if (winner < 0) {
            payment = 0;
            yield snap(`Every virtual value is negative, so the seller keeps the item.`, 4);
        } else {
            yield snap(
                `${bidders[winner]!.name} has the highest virtual value ${phiProfile[winner]!.toFixed(3)} and wins the item.`,
                5,
            );
            const trial = [...indices];
            let critical = bidders[winner]!.values[indices[winner]!]!;
            for (let index = 0; index < bidders[winner]!.values.length; index += 1) {
                trial[winner] = index;
                if (winnerOf(trial) === winner) {
                    critical = bidders[winner]!.values[index]!;
                    break;
                }
            }
            payment = critical;
            yield snap(
                `The winner pays its critical value ${payment}, the smallest own value that still wins against the rivals.`,
                6,
            );
        }

        revenue += probability * payment;
        yield snap(
            `Weight the payment by ${probability.toFixed(4)}; expected revenue is now ${revenue.toFixed(4)}.`,
            7,
        );
        let carry = 1;
        for (let b = bidders.length - 1; b >= 0; b -= 1) {
            const size = bidders[b]!.values.length;
            const next = indices[b]! + carry;
            indices[b] = next % size;
            carry = Math.floor(next / size);
        }
    }

    winner = -1;
    payment = 0;
    yield snap(
        `Done: the optimal auction earns expected revenue ${revenue.toFixed(6)} over ${profileCount} profile(s).`,
        8,
        { done: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A bidder's value is private, so the seller should weight high values more than the probability that anyone would pay them. The virtual value does exactly that: it subtracts the chance of a higher type divided by the chance of this type. Give the item to the largest positive virtual value and charge the point where that bidder would still win. The result is the best possible expected revenue.",
        invariants: [
            "Virtual values are nondecreasing when the distribution is regular.",
            "A bidder wins only when its virtual value is at least every rival's and at least zero.",
            "The payment is the smallest own value that would still beat the rivals' virtual values.",
            "Expected revenue is the sum over profiles of probability times payment.",
        ],
        correctness:
            "Myerson's lemma expresses expected revenue as the expected virtual value of the winner minus the utility of the lowest type, which is zero under individual rationality. Maximizing pointwise gives the allocation to the highest positive virtual value and the critical-value payment, so no incentive-compatible mechanism can earn more. The payment rule is exactly the integral of the allocation probability, which makes truthful reporting optimal.",
        complexityRationale:
            "The profile table has as many entries as the product of the bidders' value counts, and each profile scans the bidders once, so the time is proportional to that product times the bidder count. The distribution, cumulative, and virtual value tables take O(bidders * values) space.",
        uses: [
            "Designing revenue-optimal single-item auctions",
            "Setting reserves in ad exchanges and procurement markets",
            "Teaching mechanism design and virtual values",
        ],
        references: [
            "Myerson, Optimal Auction Design, Mathematics of Operations Research, 1981",
            "Hartline, Mechanism Design and Approximation, chapter on single-dimensional settings",
        ],
        workedExample:
            "With A uniform on 1, 2, 3 and B uniform on 1 to 5, A has virtual values -1, 1, 3 and B has -3, -1, 1, 3, 5. At profile (3, 4) both have virtual value 3, so the tie goes to B, whose critical value 4 beats A's 3. The seller keeps the item whenever both virtual values are negative.",
    },
    id: "myerson-optimal-auction",
    name: "Myerson Optimal Auction",
    category: "game",
    complexity: { time: "O(profiles * bidders)", space: "O(bidders * values)" },
    defaultInput: {
        bidders: [
            { name: "A", values: [1, 2, 3], weights: [1, 1, 1] },
            { name: "B", values: [1, 2, 3, 4, 5], weights: [1, 1, 1, 1, 1] },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read each bidder's value distribution",
        "compute the probability f(v) and cumulative F(v) at each value",
        "compute the virtual value v - (1 - F(v)) / f(v)",
        "for each profile of values, one per bidder",
        "if every virtual value is negative, make no sale",
        "otherwise give the item to the bidder with the highest virtual value",
        "charge the winner the smallest value whose virtual value beats the rest",
        "weight the payment by the profile probability and add to revenue",
        "done: report the optimal allocation rule and expected revenue",
    ],
};

export default module;
