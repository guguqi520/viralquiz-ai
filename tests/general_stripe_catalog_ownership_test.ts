import { verifyGeneralTestCatalogItem as verify, type StripeProductEvidence, type StripePriceEvidence,
  type GeneralPlan } from "../supabase/functions/general-billing-test-webhook/catalog-ownership.ts";

const product: StripeProductEvidence = {
  id: "prod_TESTGENERAL", livemode: false, active: true, name: "ViralQuiz General Brain Challenges",
  metadata: { viralquiz_product_scope: "general_audience_only", viralquiz_plan_id: "general_premium_monthly",
    adult_access: "false", catalog_version: "general_v1" }
};
const price: StripePriceEvidence = {
  id: "price_TESTGENERAL", livemode: false, active: true, productId: product.id,
  currency: "aud", unitAmount: 999, type: "recurring",
  recurring: { interval: "month", intervalCount: 1 }, taxBehavior: "inclusive"
};
function check(value: boolean, label: string) { if (!value) throw Error(label); }
const audit = (p: StripeProductEvidence = product, q: StripePriceEvidence = price,
  plan: GeneralPlan = "general_premium_monthly") => verify(plan, p, q);
Deno.test("explicitly scoped TEST monthly plan can map but cannot grant access", () => {
  const result = audit();
  check(result.eligibleForTestMapping, "valid TEST mapping");
  check(!result.grantsEntitlement && !result.enablesCheckout, "mapping unlock");
});
Deno.test("the existing historical monthly TEST price without explicit scope is denied", () => {
  const oldProduct: StripeProductEvidence = { id: "prod_VlOn16RNZxNTe8", livemode: false,
    active: true, name: "ViralQuiz Premium TEST", metadata: {} };
  const oldPrice: StripePriceEvidence = { id: "price_1UjrzR6Y3OnFo1tHqECFKaAc",
    livemode: false, active: true, productId: oldProduct.id, currency: "aud",
    unitAmount: 999, type: "recurring", recurring: { interval: "month", intervalCount: 1 },
    taxBehavior: "unspecified" };
  const result = audit(oldProduct, oldPrice);
  check(!result.eligibleForTestMapping, "legacy price wrongly enrolled");
});
Deno.test("rejects live, mismatched and unverified product ownership", () => {
  for (const patch of [
    { livemode: true }, { active: false }, { name: "18+ Adult course" },
    { metadata: {} },
    { metadata: { ...product.metadata, adult_access: "true" } },
    { metadata: { ...product.metadata, viralquiz_plan_id: "general_premium_annual" } },
  ]) check(!audit({ ...product, ...patch }).eligibleForTestMapping, JSON.stringify(patch));
  for (const patch of [
    { livemode: true }, { active: false }, { productId: "prod_WRONG" },
    { currency: "usd" }, { unitAmount: 7999 }, { type: "one_time" },
    { taxBehavior: "unspecified" }, { recurring: { interval: "year", intervalCount: 1 } },
    { recurring: null },
  ]) check(!audit(product,{...price,...patch}).eligibleForTestMapping,JSON.stringify(patch));
});
Deno.test("one-time three-day pass has no recurring interval", () => {
  const p = { ...product, metadata: {...product.metadata,viralquiz_plan_id:"general_pass_3d"} };
  const q: StripePriceEvidence = { ...price,type:"one_time",recurring:null,unitAmount:299 };
  check(audit(p,q,"general_pass_3d").eligibleForTestMapping, "pass should map");
  check(!audit(p,{...q,recurring:{interval:"day",intervalCount:3}},"general_pass_3d").eligibleForTestMapping, "recurring pass");
});
Deno.test("annual plan requires exact annual price and interval", () => {
  const p = { ...product, metadata: {...product.metadata,viralquiz_plan_id:"general_premium_annual"} };
  const q: StripePriceEvidence = { ...price,unitAmount:7999, recurring:{interval:"year",intervalCount:1} };
  check(audit(p,q,"general_premium_annual").eligibleForTestMapping,"annual should map");
  check(!audit(p,{...q,unitAmount:999},"general_premium_annual").eligibleForTestMapping,"wrong annual price");
});
