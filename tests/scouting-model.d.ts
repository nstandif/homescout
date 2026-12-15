declare module "*/dist/scouting-model.mjs" {
  const model: {
    resolve_price(forSale: boolean, listPrice: number, avm: number): { $: string; value?: number };
    passes_price(
      forSale: boolean,
      listPrice: number,
      avm: number,
      hasMin: boolean,
      minP: number,
      hasMax: boolean,
      maxP: number
    ): boolean;
    passes_sqft(
      sqft: number,
      hasMin: boolean,
      minS: number,
      hasMax: boolean,
      maxS: number
    ): boolean;
    passes_distance(dist: number, hasMax: boolean, maxDist: number): boolean;
    matches_criteria(
      forSale: boolean,
      listPrice: number,
      avm: number,
      hasMinP: boolean,
      minP: number,
      hasMaxP: boolean,
      maxP: number,
      sqft: number,
      hasMinS: boolean,
      minS: number,
      hasMaxS: boolean,
      maxS: number,
      dist: number,
      hasMaxD: boolean,
      maxD: number
    ): boolean;
    take_n(
      xs: unknown,
      limit: number
    ): { $: string; head?: number; tail?: unknown };
  };
  export default model;
}
