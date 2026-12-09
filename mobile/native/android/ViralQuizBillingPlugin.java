package com.playviralquiz.mobile;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryProductDetailsResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Arrays;
import java.util.List;

/**
 * Ordinary digital-subscription Google Play Billing 9.2.1 bridge.
 *
 * Internal native build only: queries the real Play Billing service when
 * available. Does not launch purchases until merchant products, signed user
 * verification, RTDN, refunds and server entitlements pass full release QA.
 * Never acknowledges, consumes, or grants a purchase from JavaScript.
 */
@CapacitorPlugin(name = "ViralQuizBilling")
public final class ViralQuizBillingPlugin extends Plugin implements PurchasesUpdatedListener {
    private static final String MONTHLY = "general_premium_monthly_google";
    private static final String ANNUAL = "general_premium_annual_google";
    private static final String PASS_3D = "general_pass_3d_google";
    private static final boolean PURCHASES_ENABLED = false;
    private BillingClient client;

    @Override
    public void load() {
        client = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder()
                .enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    @PluginMethod
    public void readiness(PluginCall call) {
        JSObject value = new JSObject();
        value.put("platform", "google_play");
        value.put("billingLibrary", "9.2.1");
        value.put("playConnected", client != null && client.isReady());
        value.put("purchasesEnabled", PURCHASES_ENABLED);
        value.put("serverVerificationRequired", true);
        value.put("clientEntitlementGranted", false);
        value.put("adultAccess", false);
        call.resolve(value);
    }

    /** Real provider product lookup; no customer charge, token or grant. */
    @PluginMethod
    public void queryProducts(PluginCall call) {
        if (client == null) {
            call.reject("billing_unavailable");
            return;
        }
        if (client.isReady()) {
            requestProducts(call);
            return;
        }
        client.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    requestProducts(call);
                } else {
                    call.reject("google_play_billing_not_ready");
                }
            }
            @Override public void onBillingServiceDisconnected() {
                // The BillingClient automatically reconnects on subsequent queries.
            }
        });
    }

    private void requestProducts(PluginCall call) {
        List<QueryProductDetailsParams.Product> ids = Arrays.asList(
            QueryProductDetailsParams.Product.newBuilder()
                .setProductId(MONTHLY).setProductType(BillingClient.ProductType.SUBS).build(),
            QueryProductDetailsParams.Product.newBuilder()
                .setProductId(ANNUAL).setProductType(BillingClient.ProductType.SUBS).build(),
            QueryProductDetailsParams.Product.newBuilder()
                .setProductId(PASS_3D).setProductType(BillingClient.ProductType.INAPP).build()
        );
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
            .setProductList(ids).build();
        client.queryProductDetailsAsync(params,
            (BillingResult result, QueryProductDetailsResult details) -> {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject("product_catalog_unavailable");
                    return;
                }
                JSArray found = new JSArray();
                for (ProductDetails item : details.getProductDetailsList()) {
                    JSObject product = new JSObject();
                    product.put("id", item.getProductId());
                    product.put("title", item.getTitle());
                    product.put("type", item.getProductType());
                    // Prices and eligible offers must be displayed directly
                    // from the current Play catalog, never from Stripe.
                    found.put(product);
                }
                JSObject out = new JSObject();
                out.put("products", found);
                out.put("purchasesEnabled", PURCHASES_ENABLED);
                out.put("entitlementGranted", false);
                call.resolve(out);
            });
    }

    @PluginMethod
    public void purchase(PluginCall call) {
        // This is a store-internal development build: charge gating is
        // intentionally independent of JavaScript or remote feature flags.
        // Never enable until server-signed entitlement + RTDN tested.
        call.reject("native_purchase_release_not_approved");
    }

    @Override
    public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        // Callback intentionally cannot acknowledge or grant any purchase.
        // A future reviewed server verifier must validate the Play purchase
        // token, user identity, product, expiry, voids and acknowledgement.
        JSObject out = new JSObject();
        out.put("responseCode", result.getResponseCode());
        out.put("entitlementGranted", false);
        out.put("adultAccess", false);
        notifyListeners("billingStatusChanged", out);
    }
}
