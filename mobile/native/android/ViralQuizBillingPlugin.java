package com.playviralquiz.mobile;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Google Play Billing bridge. Provider prices and offers are read from Play.
 * No receipt is acknowledged, consumed, or converted to access by this client.
 * Keep purchases disabled until signed builds, server grants and lifecycle tests
 * have passed with the actual merchant catalog. Remote JS cannot enable it.
 */
@CapacitorPlugin(name = "ViralQuizBilling")
public final class ViralQuizBillingPlugin extends Plugin implements PurchasesUpdatedListener {
    private static final String MONTHLY = "general_premium_monthly_google";
    private static final String ANNUAL = "general_premium_annual_google";
    private static final String PASS_3D = "general_pass_3d_google";
    private static final boolean PURCHASES_ENABLED = false;
    private BillingClient client;
    private boolean connecting = false;
    private boolean purchaseInFlight = false;
    private final List<Runnable> readyActions = new ArrayList<>();
    private final List<PluginCall> readyCalls = new ArrayList<>();

    @Override public void load() {
        client = BillingClient.newBuilder(getContext()).setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection().build();
    }

    @Override protected void handleOnDestroy() {
        if (client != null) client.endConnection();
        for (PluginCall call : readyCalls) call.reject("billing_unavailable");
        readyCalls.clear(); readyActions.clear();
        super.handleOnDestroy();
    }

    private static boolean allowed(String id) {
        return MONTHLY.equals(id) || ANNUAL.equals(id) || PASS_3D.equals(id);
    }
    private static String productType(String id) {
        return PASS_3D.equals(id) ? BillingClient.ProductType.INAPP : BillingClient.ProductType.SUBS;
    }
    private void whenReady(PluginCall call, Runnable action) {
        if (client == null || getActivity() == null) { call.reject("billing_unavailable"); return; }
        getActivity().runOnUiThread(() -> {
            if (client.isReady()) { action.run(); return; }
            readyCalls.add(call); readyActions.add(action);
            if (connecting) return;
            connecting = true;
            client.startConnection(new BillingClientStateListener() {
                @Override public void onBillingSetupFinished(BillingResult result) {
                    connecting = false;
                    List<PluginCall> calls = new ArrayList<>(readyCalls);
                    List<Runnable> actions = new ArrayList<>(readyActions);
                    readyCalls.clear(); readyActions.clear();
                    if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                        for (Runnable run : actions) run.run();
                    } else for (PluginCall pending : calls) pending.reject("google_play_billing_not_ready");
                }
                @Override public void onBillingServiceDisconnected() { connecting = false; }
            });
        });
    }

    @PluginMethod public void readiness(PluginCall call) {
        JSObject value = new JSObject();
        value.put("platform", "google_play"); value.put("billingLibrary", "9.2.1");
        value.put("playConnected", client != null && client.isReady());
        value.put("purchasesEnabled", PURCHASES_ENABLED);
        value.put("serverVerificationRequired", true); value.put("clientEntitlementGranted", false);
        call.resolve(value);
    }

    @PluginMethod public void queryProducts(PluginCall call) {
        whenReady(call, () -> {
            JSArray found = new JSArray();
            // Google requires separate requests for subscription and one-time products.
            queryType(call, Arrays.asList(MONTHLY, ANNUAL), BillingClient.ProductType.SUBS, found,
                () -> queryType(call, Collections.singletonList(PASS_3D), BillingClient.ProductType.INAPP, found,
                    () -> {
                        JSObject out = new JSObject(); out.put("products", found);
                        out.put("purchasesEnabled", PURCHASES_ENABLED); out.put("entitlementGranted", false);
                        call.resolve(out);
                    }));
        });
    }
    private void queryType(PluginCall call, List<String> ids, String type, JSArray found, Runnable done) {
        List<QueryProductDetailsParams.Product> products = new ArrayList<>();
        for (String id : ids) products.add(QueryProductDetailsParams.Product.newBuilder()
            .setProductId(id).setProductType(type).build());
        client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(products).build(),
            (result, details) -> {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject("product_catalog_unavailable"); return;
                }
                for (ProductDetails detail : details.getProductDetailsList()) {
                    if (!allowed(detail.getProductId()) || !type.equals(detail.getProductType())) continue;
                    JSObject item = new JSObject();
                    item.put("id", detail.getProductId()); item.put("type", detail.getProductType());
                    item.put("offers", offers(detail)); found.put(item);
                }
                done.run();
            });
    }
    private JSArray offers(ProductDetails product) {
        JSArray result = new JSArray();
        if (BillingClient.ProductType.SUBS.equals(product.getProductType())) {
            List<ProductDetails.SubscriptionOfferDetails> items = product.getSubscriptionOfferDetails();
            if (items == null) return result;
            for (ProductDetails.SubscriptionOfferDetails item : items) {
                // Launch supports regular auto-renewing base plans only. Introductory
                // offers and trials need their own complete disclosures and server rules.
                if (item.getOfferId() != null) continue;
                List<ProductDetails.PricingPhase> phases = item.getPricingPhases().getPricingPhaseList();
                if (phases.size() != 1) continue;
                ProductDetails.PricingPhase phase = phases.get(0);
                if (phase.getRecurrenceMode() != ProductDetails.RecurrenceMode.INFINITE_RECURRING) continue;
                JSObject offer = new JSObject();
                offer.put("offerToken", item.getOfferToken()); offer.put("basePlanId", item.getBasePlanId());
                offer.put("formattedPrice", phase.getFormattedPrice()); offer.put("currency", phase.getPriceCurrencyCode());
                offer.put("billingPeriod", phase.getBillingPeriod()); result.put(offer);
            }
        } else {
            List<ProductDetails.OneTimePurchaseOfferDetails> items = product.getOneTimePurchaseOfferDetailsList();
            if (items == null) return result;
            for (ProductDetails.OneTimePurchaseOfferDetails item : items) {
                if (item.getOfferId() != null || item.getRentalDetails() != null || item.getPreorderDetails() != null) continue;
                JSObject offer = new JSObject();
                offer.put("offerToken", item.getOfferToken()); offer.put("purchaseOptionId", item.getPurchaseOptionId());
                offer.put("formattedPrice", item.getFormattedPrice()); offer.put("currency", item.getPriceCurrencyCode());
                offer.put("billingPeriod", "P3D"); result.put(offer);
            }
        }
        return result;
    }

    @PluginMethod public void purchase(PluginCall call) {
        if (!PURCHASES_ENABLED) { call.reject("native_purchase_release_not_approved"); return; }
        String productId = call.getString("productId");
        String offerToken = call.getString("offerToken");
        String binding = call.getString("obfuscatedAccountId");
        if (!allowed(productId) || offerToken == null || offerToken.length() < 1 || offerToken.length() > 4096 ||
                binding == null || !binding.matches("[0-9a-f]{64}")) {
            call.reject("invalid_purchase_context"); return;
        }
        whenReady(call, () -> {
            if (purchaseInFlight) { call.reject("purchase_already_in_progress"); return; }
            purchaseInFlight = true;
            // Refresh before purchase; an old cached offer must never silently change.
            QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
                .setProductId(productId).setProductType(productType(productId)).build();
            client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(product)).build(), (result, details) -> {
                    if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || details.getProductDetailsList().size() != 1) {
                        purchaseInFlight = false; call.reject("product_catalog_unavailable"); return;
                    }
                    ProductDetails detail = details.getProductDetailsList().get(0);
                    JSArray available = offers(detail); boolean matched = false;
                    for (int index = 0; index < available.length(); index++) {
                        if (offerToken.equals(available.optJSONObject(index).optString("offerToken"))) matched = true;
                    }
                    if (!productId.equals(detail.getProductId()) || !matched) {
                        purchaseInFlight = false; call.reject("product_offer_changed"); return;
                    }
                    BillingFlowParams.ProductDetailsParams item = BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(detail).setOfferToken(offerToken).build();
                    BillingFlowParams params = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(Collections.singletonList(item)).setObfuscatedAccountId(binding).build();
                    if (getActivity() == null) { purchaseInFlight = false; call.reject("billing_unavailable"); return; }
                    getActivity().runOnUiThread(() -> {
                        BillingResult launched = client.launchBillingFlow(getActivity(), params);
                        JSObject out = new JSObject(); out.put("responseCode", launched.getResponseCode());
                        out.put("entitlementGranted", false);
                        if (launched.getResponseCode() != BillingClient.BillingResponseCode.OK) purchaseInFlight = false;
                        call.resolve(out);
                    });
                });
        });
    }

    @PluginMethod public void restore(PluginCall call) {
        whenReady(call, () -> {
            JSArray receipts = new JSArray();
            restoreType(call, BillingClient.ProductType.SUBS, receipts,
                () -> restoreType(call, BillingClient.ProductType.INAPP, receipts, () -> {
                    JSObject out = new JSObject(); out.put("purchases", receipts);
                    out.put("entitlementGranted", false); call.resolve(out);
                }));
        });
    }
    private void restoreType(PluginCall call, String type, JSArray receipts, Runnable done) {
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(type).build(), (result, purchases) -> {
            if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) { call.reject("restore_unavailable"); return; }
            if (purchases != null) for (Purchase purchase : purchases) {
                JSObject safe = receipt(purchase); if (safe != null) receipts.put(safe);
            }
            done.run();
        });
    }
    private JSObject receipt(Purchase purchase) {
        List<String> products = purchase.getProducts(); String token = purchase.getPurchaseToken();
        if (products.size() != 1 || !allowed(products.get(0)) || token == null || token.length() < 8 || token.length() > 4096) return null;
        JSObject out = new JSObject(); out.put("productId", products.get(0)); out.put("purchaseToken", token);
        out.put("state", purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED ? "purchased" :
            purchase.getPurchaseState() == Purchase.PurchaseState.PENDING ? "pending" : "unspecified");
        out.put("acknowledged", purchase.isAcknowledged()); out.put("quantity", purchase.getQuantity());
        out.put("entitlementGranted", false); return out;
    }
    @Override public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        purchaseInFlight = false;
        JSObject event = new JSObject(); event.put("responseCode", result.getResponseCode());
        event.put("cancelled", result.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED);
        JSArray receipts = new JSArray();
        if (result.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null)
            for (Purchase purchase : purchases) { JSObject safe = receipt(purchase); if (safe != null) receipts.put(safe); }
        event.put("purchases", receipts); event.put("entitlementGranted", false);
        // No logging or persistent client queue of bearer purchase tokens.
        notifyListeners("billingPurchasesChanged", event);
    }
}
