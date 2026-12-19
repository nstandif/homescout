import { describe, expect, it } from "bun:test";
import { AppError } from "../src/domain/errors";
import {
  RealtorClient,
  pageTakeCount,
  resolveInspectTarget,
  resolveListingStatus,
  shouldFetchNextPage,
} from "../src/providers/realtor-client";
import {
  DEFAULT_HEADERS,
  HOME_DETAILS_QUERY,
  HOME_SEARCH_QUERY,
  REALTOR_GRAPHQL_URL,
  SEARCH_SUGGESTIONS_QUERY,
  minifyQuery,
} from "../src/providers/realtor-queries";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function readGraphQLBody(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<{ operationName: string; query: string; variables: Record<string, unknown> }> {
  const raw =
    input instanceof Request
      ? await input.clone().text()
      : String(init?.body ?? "");
  return JSON.parse(raw) as {
    operationName: string;
    query: string;
    variables: Record<string, unknown>;
  };
}

describe("realtor-queries", () => {
  it("exports expected endpoint, headers, and queries", () => {
    expect(REALTOR_GRAPHQL_URL).toBe("https://www.realtor.com/frontdoor/graphql");
    expect(DEFAULT_HEADERS["rdc-client-name"]).toBe("RDC_WEB_SRP_FS_PAGE");
    expect(SEARCH_SUGGESTIONS_QUERY).toContain("Search_suggestions");
    expect(HOME_SEARCH_QUERY).toContain("GetHomeSearch");
    expect(HOME_DETAILS_QUERY).toContain("GetHomeDetails");
    expect(HOME_DETAILS_QUERY).toContain("currentValues: current_values");
  });

  it("minifyQuery collapses whitespace and trims", () => {
    const raw = "  query   Test(\n  $id: ID!\n) {\n  home(property_id:   $id) {\n    property_id\n  }\n}\n ";
    expect(minifyQuery(raw)).toBe("query Test( $id: ID! ) { home(property_id: $id) { property_id } }");
  });
});

describe("resolveListingStatus", () => {
  it("forces pending when isPending or isContingent is true", () => {
    expect(resolveListingStatus("for_sale", true, false)).toBe("pending");
    expect(resolveListingStatus("for_sale", false, true)).toBe("pending");
    expect(resolveListingStatus("sold", true, true)).toBe("pending");
  });

  it("maps unflagged raw statuses accurately", () => {
    expect(resolveListingStatus("for_sale", false, false)).toBe("for_sale");
    expect(resolveListingStatus("FOR_SALE", false, false)).toBe("for_sale");
    expect(resolveListingStatus("pending", false, false)).toBe("pending");
    expect(resolveListingStatus("contingent", false, false)).toBe("pending");
    expect(resolveListingStatus("sold", false, false)).toBe("sold");
    expect(resolveListingStatus("off_market", false, false)).toBe("off_market");
    expect(resolveListingStatus(null, false, false)).toBe("off_market");
  });
});

describe("resolveInspectTarget", () => {
  it("resolves numeric IDs and strips homeharvest: prefix", () => {
    expect(resolveInspectTarget("12345")).toEqual({
      kind: "direct_id",
      propertyId: "12345",
    });
    expect(resolveInspectTarget("homeharvest:12345")).toEqual({
      kind: "direct_id",
      propertyId: "12345",
    });
  });

  it("extracts propertyId from Realtor.com detail URLs with _M suffix", () => {
    expect(
      resolveInspectTarget(
        "https://www.realtor.com/realestateandhomes-detail/100-Main-St_Austin_TX_78701_M12345-67890"
      )
    ).toEqual({
      kind: "direct_id",
      propertyId: "1234567890",
    });

    expect(
      resolveInspectTarget(
        "homeharvest:https://www.realtor.com/realestateandhomes-detail/100-Main-St_Austin_TX_78701_M12345-67890?from=srp"
      )
    ).toEqual({
      kind: "direct_id",
      propertyId: "1234567890",
    });
  });

  it("falls back to search for street addresses", () => {
    expect(resolveInspectTarget("100 Main St, Austin, TX 78701")).toEqual({
      kind: "search",
      query: "100 Main St, Austin, TX 78701",
    });
    expect(resolveInspectTarget("homeharvest:100 Main St, Austin, TX 78701")).toEqual({
      kind: "search",
      query: "100 Main St, Austin, TX 78701",
    });
  });
});

describe("pagination helpers", () => {
  it("pageTakeCount caps at remaining limit and pageLen", () => {
    expect(pageTakeCount(0, 50, 200)).toBe(50);
    expect(pageTakeCount(180, 250, 200)).toBe(70);
    expect(pageTakeCount(250, 250, 200)).toBe(0);
    expect(pageTakeCount(300, 250, 200)).toBe(0);
    expect(pageTakeCount(0, 100, 25)).toBe(25);
  });

  it("shouldFetchNextPage respects limit, total, pageSize, and lastPageLen", () => {
    expect(shouldFetchNextPage(200, 500, 400, 200, 200)).toBe(true);
    expect(shouldFetchNextPage(400, 500, 400, 200, 200)).toBe(false);
    expect(shouldFetchNextPage(200, 200, 400, 200, 200)).toBe(false);
    expect(shouldFetchNextPage(200, 500, 400, 0, 200)).toBe(false);
    expect(shouldFetchNextPage(200, 500, 400, 200, 0)).toBe(false);
  });
});

describe("RealtorClient", () => {
  it("searchSuggestions prefers mpr_id and falls back to stripping addr: from _id", async () => {
    const fetch1 = (async () =>
      jsonResponse({
        data: {
          search_suggestions: {
            geo_results: [
              {
                text: "100 Main St, Austin, TX 78701",
                geo: {
                  _id: "addr:99999",
                  mpr_id: "123456",
                  area_type: "address",
                  centroid: { lat: 30.2672, lon: -97.7431 },
                },
              },
            ],
          },
        },
      })) as unknown as typeof fetch;

    const client1 = new RealtorClient({ fetch: fetch1, delay: () => 0 });
    expect(await client1.searchSuggestions("100 Main St, Austin, TX")).toEqual({
      text: "100 Main St, Austin, TX 78701",
      areaType: "address",
      mprId: "123456",
      centroid: { lat: 30.2672, lng: -97.7431 },
    });

    const fetch2 = (async () =>
      jsonResponse({
        data: {
          search_suggestions: {
            geo_results: [
              {
                text: "200 Oak Ave, Austin, TX",
                geo: {
                  _id: "addr:777888",
                  area_type: "address",
                  centroid: null,
                },
              },
            ],
          },
        },
      })) as unknown as typeof fetch;

    const client2 = new RealtorClient({ fetch: fetch2, delay: () => 0 });
    expect(await client2.searchSuggestions("200 Oak Ave")).toEqual({
      text: "200 Oak Ave, Austin, TX",
      areaType: "address",
      mprId: "777888",
      centroid: null,
    });
  });

  it("searchSuggestions returns null when geo_results is empty", async () => {
    const mockFetch = (async () =>
      jsonResponse({
        data: {
          search_suggestions: {
            geo_results: [],
          },
        },
      })) as unknown as typeof fetch;

    const client = new RealtorClient({ fetch: mockFetch, delay: () => 0 });
    expect(await client.searchSuggestions("Nowhere")).toBeNull();
  });

  it("homeSearch paginates across 2 pages capped at limit and maps includeOffMarket status", async () => {
    const requests: Array<{ query: string; variables: Record<string, unknown> }> = [];
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const body = await readGraphQLBody(input, init);
      requests.push({ query: body.query, variables: body.variables });

      const offset = Number(body.variables.offset ?? 0);
      if (offset === 0) {
        return jsonResponse({
          data: {
            home_search: {
              count: 2,
              total: 4,
              results: [{ property_id: "1" }, { property_id: "2" }],
            },
          },
        });
      }
      return jsonResponse({
        data: {
          home_search: {
            count: 2,
            total: 4,
            results: [{ property_id: "3" }, { property_id: "4" }],
          },
        },
      });
    }) as unknown as typeof fetch;

    const client = new RealtorClient({ fetch: mockFetch, delay: () => 0 });
    const homes = await client.homeSearch({
      locationText: "Austin, TX",
      includeOffMarket: true,
      limit: 3,
    });

    expect(homes.map((h) => h.property_id)).toEqual(["1", "2", "3"]);
    expect(requests).toHaveLength(2);
    expect(requests[0]!.variables).toEqual({
      search_location: { location: "Austin, TX" },
      offset: 0,
    });
    expect(requests[1]!.variables).toEqual({
      search_location: { location: "Austin, TX" },
      offset: 2,
    });
    expect(requests[0]!.query).toContain("status: [for_sale, off_market, sold]");

    requests.length = 0;
    await client.homeSearch({
      locationText: "Austin, TX",
      includeOffMarket: false,
      limit: 2,
    });
    expect(requests[0]!.query).toContain("status: [for_sale]");
  });

  it("homeSearch returns partial page 1 results when page 2 fails", async () => {
    let calls = 0;
    const mockFetch = (async () => {
      calls++;
      if (calls === 1) {
        return jsonResponse({
          data: {
            home_search: {
              count: 2,
              total: 5,
              results: [{ property_id: "1" }, { property_id: "2" }],
            },
          },
        });
      }
      return jsonResponse({ message: "Forbidden" }, 403);
    }) as unknown as typeof fetch;

    const client = new RealtorClient({ fetch: mockFetch, delay: () => 0 });
    const homes = await client.homeSearch({
      locationText: "Austin, TX",
      includeOffMarket: false,
      limit: 5,
    });

    expect(homes.map((h) => h.property_id)).toEqual(["1", "2"]);
  });

  it("getHomeDetails returns home object or null", async () => {
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const body = await readGraphQLBody(input, init);
      if (body.variables.property_id === "123") {
        return jsonResponse({
          data: { home: { property_id: "123", list_price: 500000 } },
        });
      }
      return jsonResponse({ data: { home: null } });
    }) as unknown as typeof fetch;

    const client = new RealtorClient({ fetch: mockFetch, delay: () => 0 });
    expect(await client.getHomeDetails("123")).toEqual({
      property_id: "123",
      list_price: 500000,
    });
    expect(await client.getHomeDetails("999")).toBeNull();
  });

  it("fails fast on HTTP 403 with exactly 1 fetch call and throws AppError(UPSTREAM_ERROR)", async () => {
    let calls = 0;
    const mockFetch = (async () => {
      calls++;
      return jsonResponse({ error: "blocked" }, 403);
    }) as unknown as typeof fetch;

    const client = new RealtorClient({
      fetch: mockFetch,
      retryLimit: 3,
      delay: () => 0,
    });

    let thrown: unknown;
    try {
      await client.searchSuggestions("Austin, TX");
    } catch (err) {
      thrown = err;
    }

    expect(calls).toBe(1);
    expect(thrown).toBeInstanceOf(AppError);
    expect((thrown as AppError).code).toBe("UPSTREAM_ERROR");
  });

  it("retries HTTP 429 and 503 up to retryLimit and succeeds on recovery", async () => {
    let calls = 0;
    const mockFetch = (async () => {
      calls++;
      if (calls === 1) return jsonResponse({ error: "rate limited" }, 429);
      if (calls === 2) return jsonResponse({ error: "unavailable" }, 503);
      return jsonResponse({
        data: {
          search_suggestions: {
            geo_results: [
              {
                text: "Austin, TX",
                geo: { _id: "city:austin", area_type: "city" },
              },
            ],
          },
        },
      });
    }) as unknown as typeof fetch;

    const client = new RealtorClient({
      fetch: mockFetch,
      retryLimit: 3,
      delay: () => 0,
    });

    const result = await client.searchSuggestions("Austin, TX");
    expect(calls).toBe(3);
    expect(result?.text).toBe("Austin, TX");
  });

  it("throws AppError(UPSTREAM_ERROR) when retries on 429/503 are exhausted", async () => {
    let calls = 0;
    const mockFetch = (async () => {
      calls++;
      return jsonResponse({ error: "rate limited" }, 429);
    }) as unknown as typeof fetch;

    const client = new RealtorClient({
      fetch: mockFetch,
      retryLimit: 2,
      delay: () => 0,
    });

    let thrown: unknown;
    try {
      await client.getHomeDetails("123");
    } catch (err) {
      thrown = err;
    }

    expect(calls).toBe(3);
    expect(thrown).toBeInstanceOf(AppError);
    expect((thrown as AppError).code).toBe("UPSTREAM_ERROR");
  });

  it("checks json.errors only when queried data field is missing or null", async () => {
    const partialFetch = (async () =>
      jsonResponse({
        data: { home: { property_id: "123" } },
        errors: [{ message: "Non-fatal field warning" }],
      })) as unknown as typeof fetch;

    const client1 = new RealtorClient({ fetch: partialFetch, delay: () => 0 });
    expect(await client1.getHomeDetails("123")).toEqual({ property_id: "123" });

    const errorFetch = (async () =>
      jsonResponse({
        data: { home: null },
        errors: [{ message: "Upstream GraphQL error" }],
      })) as unknown as typeof fetch;

    const client2 = new RealtorClient({ fetch: errorFetch, delay: () => 0 });
    let thrown: unknown;
    try {
      await client2.getHomeDetails("123");
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(AppError);
    expect((thrown as AppError).code).toBe("UPSTREAM_ERROR");
    expect((thrown as AppError).message).toContain("Upstream GraphQL error");
  });

  it("caps Retry-After delays with maxRetryAfter so large Retry-After headers do not hang", async () => {
    let calls = 0;
    const mockFetch = (async () => {
      calls++;
      if (calls === 1) {
        return new Response(JSON.stringify({ error: "rate limited" }), {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": "3600",
          },
        });
      }
      return jsonResponse({
        data: {
          search_suggestions: {
            geo_results: [
              {
                text: "Austin, TX",
                geo: { _id: "city:austin", area_type: "city" },
              },
            ],
          },
        },
      });
    }) as unknown as typeof fetch;

    const client = new RealtorClient({
      fetch: mockFetch,
      retryLimit: 1,
      backoffLimit: 5,
      delay: () => 0,
    });

    const start = Date.now();
    const result = await client.searchSuggestions("Austin, TX");
    const elapsedMs = Date.now() - start;

    expect(calls).toBe(2);
    expect(result?.text).toBe("Austin, TX");
    expect(elapsedMs).toBeLessThan(1_000);
  });

  it("maps TimeoutError to AppError(UPSTREAM_ERROR)", async () => {
    let calls = 0;
    const mockFetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      calls++;
      return new Promise<Response>((_resolve, reject) => {
        const signal = input instanceof Request ? input.signal : init?.signal;
        signal?.addEventListener(
          "abort",
          () => {
            reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
          },
          { once: true }
        );
      });
    }) as unknown as typeof fetch;

    const client = new RealtorClient({
      fetch: mockFetch,
      timeout: 15,
      retryLimit: 0,
    });

    let thrown: unknown;
    try {
      await client.getHomeDetails("123");
    } catch (err) {
      thrown = err;
    }

    expect(calls).toBe(1);
    expect(thrown).toBeInstanceOf(AppError);
    expect((thrown as AppError).code).toBe("UPSTREAM_ERROR");
    expect((thrown as AppError).message).toContain("timed out");
  });

  it("fails fast on non-403 non-retryable 4xx statuses (400, 404) in 1 attempt with AppError(UPSTREAM_ERROR)", async () => {
    for (const status of [400, 404]) {
      let calls = 0;
      const mockFetch = (async () => {
        calls++;
        return jsonResponse({ error: `HTTP ${status}` }, status);
      }) as unknown as typeof fetch;

      const client = new RealtorClient({
        fetch: mockFetch,
        retryLimit: 3,
        delay: () => 0,
      });

      let thrown: unknown;
      try {
        await client.getHomeDetails("123");
      } catch (err) {
        thrown = err;
      }

      expect(calls).toBe(1);
      expect(thrown).toBeInstanceOf(AppError);
      expect((thrown as AppError).code).toBe("UPSTREAM_ERROR");
      expect((thrown as AppError).message).toContain(`HTTP ${status}`);
    }
  });
});
