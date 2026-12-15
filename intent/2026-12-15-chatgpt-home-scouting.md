# Easily find and scout future US homes inside ChatGPT

- Author: Nathan Standiford
- Captured: 2026-12-15
- Status: agreed
- Source: idea

## Problem

The originator wants to do "simple scouting for a future home" in the US, including homes that are not currently for sale, filtered by pricing, sqft, school district, and distance to work. Existing home-search sites have "a lot of chrome" and do not offer the "more personalized experience" the originator already has in ChatGPT, where the assistant knows their preferences and interests and can tailor recommendations accordingly.

## Proposed Outcome

From inside ChatGPT, the originator can easily find US homes — whether currently for sale or not — using four search criteria:

- pricing
- sqft
- school district
- distance to work

For matching homes, ChatGPT receives enough context (including a description of each home) to draw on what it already knows about the originator and return:

- **Personalized recommendations** tailored to their known interests and preferences (for example: "if the home had a pool for my underwater basketweaving hobby, i'd probably want chatgpt to show me homes with pools based on what it knows").
- **A narrative** explaining why the originator would like both the neighborhood and the particular home.

It is done when the originator can personally run these scouting queries in ChatGPT across all four criteria (including off-market homes) and get grounded, personalized recommendations and neighborhood/home fit narratives without dealing with the UI chrome of traditional real-estate sites.

## Affected Users and Systems

- **Users:** Only the originator ("myself") for personal use. No other users or public publishing are in scope.
- **Systems:** A standalone personal integration into ChatGPT, plus whatever existing real-estate API or external website is used for property data. No existing production systems are affected.

## Constraints

- **Geography:** US market.
- **Listing status:** Homes do not need to be for sale.
- **Platform (hard requirement):** Must ship inside ChatGPT ("shipping inside ChatGPT is a hard requirement") so it works within the originator's personalized ChatGPT experience.
- **Distribution:** Personal use only; no need to publish publicly.
- **Cost:** Free or low cost ("let's keep it free / low cost").
- **Build scope:** Avoid building a real-estate data API from scratch when an existing API or scrapable website can satisfy the criteria.

## Open Questions

- **ChatGPT integration mechanism** *(originator's hypothesis: "chatgpt plugin")*: Which current ChatGPT extension mechanism supports private, unpublished personal use while keeping access to ChatGPT's personalization/memory about the user?
- **Data source** *(originator's hypothesis: "if there is an api that does fit this criteria or a web site that does this where we can scrape, use that first")*: Which free or low-cost US property API or scrapable site covers off-market homes, the four search criteria, and home descriptions — and what are the ToS, anti-bot, and reliability tradeoffs if scraping is used?
- **Search criteria semantics:**
  - How should **pricing** be defined for homes not currently for sale (e.g., estimated value/AVM, last sale price, tax assessment)?
  - How should **distance to work** be measured (e.g., straight-line distance vs. driving/transit commute time)?
- **Context fields for ChatGPT:** Beyond a home description, what property features (e.g., pool, yard, lot attributes) and neighborhood details should be returned so ChatGPT can reliably connect homes to what it knows about the user and write useful narratives?
