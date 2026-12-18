/// <reference path="./scouting-model.d.ts" />
import { describe, expect, it } from "bun:test";
import fc from "fast-check";
import {
  matchesCriteria,
  passesDistance,
  passesPrice,
  passesSqft,
  resolveEffectivePrice,
  sortAndLimitHomes,
} from "../src/domain/scouting";
import type { HomeSummary, ScoutCriteria } from "../src/domain/types";
import model from "../dist/scouting-model.mjs";

const toBendBool = (b: boolean) => b;
const fromBendBool = (v: unknown) => Boolean(v);

function toBendList(xs: number[]): unknown {
  let acc: unknown = { $: "Nil" };
  for (let i = xs.length - 1; i >= 0; i--) {
    acc = { $: "Con", head: xs[i], tail: acc };
  }
  return acc;
}

function fromBendList(v: { $: string; head?: number; tail?: unknown }): number[] {
  const out: number[] = [];
  let cur: { $: string; head?: number; tail?: unknown } = v;
  while (cur.$ === "Con") {
    out.push(Number(cur.head));
    cur = cur.tail as typeof cur;
  }
  return out;
}

function makeHome(
  forSale: boolean,
  listPrice: number,
  avm: number,
  sqft: number,
  dist: number
): HomeSummary {
  const status = forSale ? "for_sale" : "off_market";
  const resolved = resolveEffectivePrice({
    status,
    listPrice: listPrice > 0 ? listPrice : null,
    avm: avm > 0 ? avm : null,
  });
  return {
    id: "home:1",
    url: null,
    primaryPhoto: null,
    address: "123 Test St",
    status,
    price: {
      effective: resolved?.value ?? null,
      source: resolved?.source ?? null,
      listPrice: listPrice > 0 ? listPrice : null,
      avm: avm > 0 ? avm : null,
    },
    sqft: sqft > 0 ? sqft : null,
    beds: null,
    baths: null,
    yearBuilt: null,
    lotSqft: null,
    distanceMiles: dist,
    lat: null,
    lng: null,
  };
}

describe("differential property tests vs compiled Bend model", () => {
  it("resolveEffectivePrice matches Bend resolve_price", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.nat({ max: 200 }),
        fc.nat({ max: 200 }),
        (forSale, listPrice, avm) => {
          const tsRes = resolveEffectivePrice({
            status: forSale ? "for_sale" : "off_market",
            listPrice: listPrice > 0 ? listPrice : null,
            avm: avm > 0 ? avm : null,
          });
          const bendRes = model.resolve_price(
            toBendBool(forSale),
            listPrice,
            avm
          ) as { $: string; value?: number };

          if (tsRes === null) {
            expect(bendRes.$).toBe("None");
          } else {
            expect(bendRes.$).toBe("Some");
            expect(Number(bendRes.value)).toBe(tsRes.value);
          }
        }
      )
    );
  });

  it("passesPrice matches Bend passes_price", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.nat({ max: 200 }),
        fc.nat({ max: 200 }),
        fc.boolean(),
        fc.nat({ max: 200 }),
        fc.boolean(),
        fc.nat({ max: 200 }),
        (forSale, lp, avm, hasMin, minP, hasMax, maxP) => {
          const home = makeHome(forSale, lp, avm, 100, 10);
          const criteria: ScoutCriteria = {
            ...(hasMin ? { minPrice: minP } : {}),
            ...(hasMax ? { maxPrice: maxP } : {}),
          };
          const tsVal = passesPrice(home, criteria);
          const bendVal = fromBendBool(
            model.passes_price(
              toBendBool(forSale),
              lp,
              avm,
              toBendBool(hasMin),
              minP,
              toBendBool(hasMax),
              maxP
            )
          );
          expect(tsVal).toBe(bendVal);
        }
      )
    );
  });

  it("passesSqft matches Bend passes_sqft", () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 200 }),
        fc.boolean(),
        fc.nat({ max: 200 }),
        fc.boolean(),
        fc.nat({ max: 200 }),
        (sqft, hasMin, minS, hasMax, maxS) => {
          const home = makeHome(true, 100, 100, sqft, 10);
          const criteria: ScoutCriteria = {
            ...(hasMin ? { minSqft: minS } : {}),
            ...(hasMax ? { maxSqft: maxS } : {}),
          };
          const tsVal = passesSqft(home, criteria);
          const bendVal = fromBendBool(
            model.passes_sqft(
              sqft,
              toBendBool(hasMin),
              minS,
              toBendBool(hasMax),
              maxS
            )
          );
          expect(tsVal).toBe(bendVal);
        }
      )
    );
  });

  it("passesDistance matches Bend passes_distance", () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 200 }),
        fc.boolean(),
        fc.nat({ max: 200 }),
        (dist, hasMax, maxD) => {
          const criteria: ScoutCriteria = hasMax ? { maxDistanceMiles: maxD } : {};
          const tsVal = passesDistance(dist, criteria);
          const bendVal = fromBendBool(
            model.passes_distance(dist, toBendBool(hasMax), maxD)
          );
          expect(tsVal).toBe(bendVal);
        }
      )
    );
  });

  it("matchesCriteria matches Bend matches_criteria", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.nat({ max: 100 }),
        fc.nat({ max: 100 }),
        fc.boolean(),
        fc.nat({ max: 100 }),
        fc.boolean(),
        fc.nat({ max: 100 }),
        fc.nat({ max: 100 }),
        fc.boolean(),
        fc.nat({ max: 100 }),
        fc.boolean(),
        fc.nat({ max: 100 }),
        fc.nat({ max: 100 }),
        fc.boolean(),
        fc.nat({ max: 100 }),
        (
          forSale,
          lp,
          avm,
          hasMinP,
          minP,
          hasMaxP,
          maxP,
          sqft,
          hasMinS,
          minS,
          hasMaxS,
          maxS,
          dist,
          hasMaxD,
          maxD
        ) => {
          const home = makeHome(forSale, lp, avm, sqft, dist);
          const criteria: ScoutCriteria = {
            ...(hasMinP ? { minPrice: minP } : {}),
            ...(hasMaxP ? { maxPrice: maxP } : {}),
            ...(hasMinS ? { minSqft: minS } : {}),
            ...(hasMaxS ? { maxSqft: maxS } : {}),
            ...(hasMaxD ? { maxDistanceMiles: maxD } : {}),
          };
          const tsVal = matchesCriteria(home, criteria);
          const bendVal = fromBendBool(
            model.matches_criteria(
              toBendBool(forSale),
              lp,
              avm,
              toBendBool(hasMinP),
              minP,
              toBendBool(hasMaxP),
              maxP,
              sqft,
              toBendBool(hasMinS),
              minS,
              toBendBool(hasMaxS),
              maxS,
              dist,
              toBendBool(hasMaxD),
              maxD
            )
          );
          expect(tsVal).toBe(bendVal);
        }
      )
    );
  });

  it("sortAndLimitHomes length matches Bend take_n length", () => {
    fc.assert(
      fc.property(
        fc.array(fc.nat({ max: 100 }), { maxLength: 30 }),
        fc.nat({ max: 35 }),
        (ids, limit) => {
          const homes = ids.map((n, idx) =>
            makeHome(true, 100, 100, 100, n + idx * 0.001)
          );
          const tsOut = sortAndLimitHomes(homes, limit);
          const bendOut = fromBendList(model.take_n(toBendList(ids), limit));
          expect(tsOut.length).toBe(bendOut.length);
        }
      )
    );
  });
});
