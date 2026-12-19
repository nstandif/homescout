/// <reference path="./realtor-model.d.ts" />
import { describe, expect, it } from "bun:test";
import fc from "fast-check";
import type { ListingStatus } from "../src/domain/types";
import {
  pageTakeCount,
  resolveInspectTarget,
  resolveListingStatus,
  shouldFetchNextPage,
} from "../src/providers/realtor-client";
import model from "../dist/realtor-model.mjs";

type BendListingStatusTag = "ForSale" | "Pending" | "Sold" | "OffMarket";

const TS_TO_BEND_STATUS: Record<ListingStatus, BendListingStatusTag> = {
  for_sale: "ForSale",
  pending: "Pending",
  sold: "Sold",
  off_market: "OffMarket",
};

function classifyRawStatusToBend(raw: unknown): BendListingStatusTag {
  const normalized = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (normalized === "for_sale" || normalized === "for sale") return "ForSale";
  if (normalized === "pending" || normalized === "contingent") return "Pending";
  if (normalized === "sold") return "Sold";
  return "OffMarket";
}

const NUMERIC_ID_RE = /^\d+$/;
const REALTOR_M_URL_RE =
  /^https?:\/\/(?:[^/]+\.)?realtor\.com\/.*?(?:_|\/)M(\d+(?:-\d+)*)(?:[/?#]|$)/i;

const rawStatusArb = fc.oneof(
  fc.constantFrom(
    "for_sale",
    "for sale",
    "  FOR_SALE  ",
    "pending",
    "contingent",
    "  Contingent ",
    "sold",
    " SOLD ",
    "off_market",
    "off market",
    "",
    null,
    undefined,
    42
  ),
  fc.string()
);

const inspectInputArb = fc.oneof(
  // Direct numeric IDs (with optional homeharvest: prefix and whitespace)
  fc
    .tuple(
      fc.boolean(),
      fc.constantFrom("", "  ", "\t"),
      fc.stringMatching(/^\d{1,12}$/),
      fc.constantFrom("", "  ")
    )
    .map(([hasPrefix, leadWs, digits, trailWs]) =>
      `${leadWs}${hasPrefix ? "homeharvest:" : ""}${leadWs}${digits}${trailWs}`
    ),
  // Realtor.com M-URLs
  fc
    .tuple(
      fc.constantFrom("http://", "https://"),
      fc.constantFrom("", "www.", "m."),
      fc.constantFrom("_", "/"),
      fc.stringMatching(/^\d{4,6}(-\d{4,6})?$/),
      fc.constantFrom("", "/", "?from=mobile", "#details")
    )
    .map(
      ([scheme, sub, sep, idPart, suffix]) =>
        `${scheme}${sub}realtor.com/realestateandhomes-detail/123-Main-St${sep}M${idPart}${suffix}`
    ),
  // Non-realtor URLs or realtor URLs without M-ID
  fc.constantFrom(
    "https://example.com/realestateandhomes-detail/123-Main-St_M12345",
    "https://www.realtor.com/realestateandhomes-detail/123-Main-St",
    "123 Main St, Austin, TX 78701",
    "homeharvest:123 Main St, Austin, TX",
    ""
  ),
  fc.string()
);

describe("differential property tests vs compiled realtor Bend model", () => {
  it("resolveListingStatus matches Bend resolve_listing_status", () => {
    fc.assert(
      fc.property(rawStatusArb, fc.boolean(), fc.boolean(), (raw, isPending, isContingent) => {
        const tsStatus = resolveListingStatus(raw, isPending, isContingent);
        const bendRaw = { $: classifyRawStatusToBend(raw) };
        const bendStatus = model.resolve_listing_status(bendRaw, isPending, isContingent);
        expect(TS_TO_BEND_STATUS[tsStatus]).toBe(bendStatus.$);
      })
    );
  });

  it("resolveInspectTarget dispatch kind matches Bend dispatch_inspect_target", () => {
    fc.assert(
      fc.property(inspectInputArb, (idOrUrl) => {
        const cleaned = idOrUrl.trim().replace(/^homeharvest:/, "").trim();
        const isNumericId = NUMERIC_ID_RE.test(cleaned);
        const isRealtorMUrl = REALTOR_M_URL_RE.test(cleaned);

        const tsTarget = resolveInspectTarget(idOrUrl);
        const bendDispatch = model.dispatch_inspect_target(isNumericId, isRealtorMUrl);

        expect(tsTarget.kind === "direct_id").toBe(bendDispatch.$ === "DirectId");
        expect(tsTarget.kind === "search").toBe(bendDispatch.$ === "SearchFallback");
      })
    );
  });

  it("pageTakeCount matches Bend page_take_count", () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 1000 }),
        fc.nat({ max: 1000 }),
        fc.nat({ max: 1000 }),
        (fetched, limit, pageLen) => {
          const tsVal = pageTakeCount(fetched, limit, pageLen);
          const bendVal = Number(model.page_take_count(fetched, limit, pageLen));
          expect(tsVal).toBe(bendVal);
        }
      )
    );
  });

  it("shouldFetchNextPage matches Bend should_fetch_next_page", () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 1000 }),
        fc.nat({ max: 1000 }),
        fc.nat({ max: 1000 }),
        fc.nat({ max: 500 }),
        fc.nat({ max: 500 }),
        (fetched, total, limit, pageSize, lastPageLen) => {
          const tsVal = shouldFetchNextPage(fetched, total, limit, pageSize, lastPageLen);
          const bendVal = Boolean(
            model.should_fetch_next_page(fetched, total, limit, pageSize, lastPageLen)
          );
          expect(tsVal).toBe(bendVal);
        }
      )
    );
  });
});
