declare module "*/dist/realtor-model.mjs" {
  type BendListingStatus = {
    $: "ForSale" | "Pending" | "Sold" | "OffMarket";
  };

  type BendInspectDispatch = {
    $: "DirectId" | "SearchFallback";
  };

  const model: {
    resolve_listing_status(
      raw: BendListingStatus,
      isPending: boolean,
      isContingent: boolean
    ): BendListingStatus;
    dispatch_inspect_target(
      isNumericId: boolean,
      isRealtorMUrl: boolean
    ): BendInspectDispatch;
    page_take_count(fetched: number, limit: number, pageLen: number): number;
    should_fetch_next_page(
      fetched: number,
      total: number,
      limit: number,
      pageSize: number,
      lastPageLen: number
    ): boolean;
  };
  export default model;
}
