export const REALTOR_GRAPHQL_URL = "https://www.realtor.com/frontdoor/graphql";

export const DEFAULT_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  Accept: "*/*",
  "Accept-Language": "en-US,en;q=0.9",
  "Cache-Control": "no-cache",
  Origin: "https://www.realtor.com",
  Pragma: "no-cache",
  Referer: "https://www.realtor.com/",
  "rdc-client-name": "RDC_WEB_SRP_FS_PAGE",
  "rdc-client-version": "3.0.2515",
  "sec-ch-ua": '"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"macOS"',
  "sec-fetch-dest": "empty",
  "sec-fetch-mode": "cors",
  "sec-fetch-site": "same-site",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
  "x-is-bot": "false",
};

export function minifyQuery(query: string): string {
  return query.replace(/\s+/g, " ").trim();
}

export const SEARCH_SUGGESTIONS_QUERY = `
query Search_suggestions($searchInput: SearchSuggestionsInput!) {
  search_suggestions(search_input: $searchInput) {
    geo_results {
      text
      geo {
        _id
        mpr_id
        area_type
        city
        state_code
        postal_code
        centroid {
          lat
          lon
        }
      }
    }
  }
}
`;

const SHARED_HOME_FIELDS = `
  property_id
  href
  status
  flags {
    is_pending
    is_contingent
  }
  list_price
  description {
    sqft
    beds
    baths_full
    baths_half
    lot_sqft
    year_built
    garage
    text
  }
  hoa {
    fee
  }
  tags
  location {
    address {
      line
      street_number
      street_direction
      street_name
      street_suffix
      unit
      city
      state_code
      postal_code
      coordinate {
        lat
        lon
      }
    }
    county {
      name
    }
    neighborhoods {
      name
    }
  }
  primary_photo(https: true) {
    href
  }
  source {
    listing_id
  }
`;

export function buildHomeSearchQuery(statuses: readonly string[]): string {
  const statusList = statuses.join(", ");
  return `
query GetHomeSearch($search_location: SearchLocation, $offset: Int) {
  home_search(
    query: {
      search_location: $search_location
      status: [${statusList}]
    }
    bucket: { sort: "fractal_v1.1.3_fr" }
    limit: 200
    offset: $offset
  ) {
    count
    total
    results {
      ${SHARED_HOME_FIELDS}
      current_estimates {
        estimate
      }
    }
  }
}
`;
}

export const HOME_SEARCH_QUERY = buildHomeSearchQuery([
  "for_sale",
  "off_market",
  "sold",
]);

export const HOME_DETAILS_QUERY = `
query GetHomeDetails($property_id: ID!) {
  home(property_id: $property_id) {
    ${SHARED_HOME_FIELDS}
    estimates {
      currentValues: current_values {
        estimate
      }
    }
  }
}
`;
