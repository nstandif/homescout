# `home-scout` Output & Error Schemas

## `scout` JSON Output (stdout)

```json
{
  "query": {
    "location": "string",
    "includeOffMarket": true,
    "minPrice": 0,
    "maxPrice": 1200000,
    "minSqft": 2000,
    "maxSqft": 4000,
    "maxDistanceMiles": 10,
    "limit": 20
  },
  "workLocation": {
    "label": "string",
    "lat": 47.6101,
    "lng": -122.2015
  },
  "count": 1,
  "homes": [
    {
      "id": "homeharvest:<id>",
      "url": "string | null",
      "primaryPhoto": "string | null",
      "address": "string",
      "status": "for_sale | off_market | sold | pending",
      "price": {
        "effective": 1120000,
        "source": "list_price | avm | null",
        "listPrice": 1120000,
        "avm": 1090000
      },
      "sqft": 2400,
      "beds": 4,
      "baths": 2.5,
      "yearBuilt": 1998,
      "lotSqft": 8500,
      "distanceMiles": 4.3,
      "lat": 47.62,
      "lng": -122.19
    }
  ]
}
```

- `workLocation` is `null` when `--work` is omitted; `distanceMiles` is `null` when `--work` is omitted or coordinates are missing.
- Optional filter fields in `query` (`minPrice`, `maxPrice`, `minSqft`, `maxSqft`, `maxDistanceMiles`) are omitted when not supplied.

## `inspect` JSON Output (stdout)

Extends `HomeSummary` above with:

```json
{
  "description": "string | null",
  "features": {
    "hasPool": "true | null",
    "parking": "string | null",
    "lotSqft": 8500,
    "hoaFee": 150,
    "tags": ["string"]
  },
  "locationDetails": {
    "neighborhoods": "string | null",
    "county": "string | null",
    "zipCode": "string | null"
  }
}
```

- `features.hasPool` is `true` (boolean `true`, not a string) only if tags or `description` mention a pool, otherwise `null` (unconfirmed, not confirmed absent).
- All numeric price/property fields (`effective`, `listPrice`, `avm`, `sqft`, `beds`, `baths`, `yearBuilt`, `lotSqft`, `hoaFee`, `distanceMiles`, `lat`, `lng`) may be `null`.

## Error Output (stderr, JSON mode)

```json
{
  "error": "INVALID_ARGS | GEOCODE_FAILED | PROVIDER_UNAVAILABLE | UPSTREAM_ERROR | NOT_FOUND | UNKNOWN_ERROR",
  "message": "string"
}
```

Exit codes: `2` for `INVALID_ARGS`; `1` for all other errors.
