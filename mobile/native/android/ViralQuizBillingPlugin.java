package com.playviralquiz.mobile;

import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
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
 * Build capabilities and authenticated server release gates are independent.
 * A production candidate can exercise an explicitly approved test context on
 * the same binary. A license-test build can never select production checkout.
 * Remote JS cannot change either compiled purchase flag or approve an account.
 */
@CapacitorPlugin(name = "ViralQuizBilling")
public final class ViralQuizBillingPlugin extends Plugin implements PurchasesUpdatedListener {
    private static final String MONTHLY = "general_premium_monthly_google";
    private static final String ANNUAL = "general_premium_annual_google";
    private static final String PASS_3D = "general_pass_3d_google";
    private static final String REMOVE_ADS = "general_remove_ads_google";
    private static final boolean PURCHASES_ENABLED = BuildConfig.VQ_PRODUCTION_PURCHASES;
    private static final boolean LICENSE_TEST_PURCHASES_ENABLED = BuildConfig.VQ_LICENSE_TEST_PURCHASES;
    private static final PurchaseModePolicy PURCHASE_MODES = new PurchaseModePolicy(
        PURCHASES_ENABLED, LICENSE_TEST_PURCHASES_ENABLED);
    // Shorter than the JS transport's 20s deadline: a delayed Play connection
    // must not launch a stale checkout after the caller has already timed out.
    private static final long PURCHASE_CONTEXT_MAX_AGE_MS = 15000;
    private BillingClient client;
    private ViralQuizAgeSignalsFlow ageSignals;
    private boolean connecting = false;
    private final Handler purchaseHandler = new Handler(Looper.getMainLooper());
    private final PurchaseGate purchaseGate = new PurchaseGate(SystemClock::elapsedRealtime,
        new PurchaseGate.Scheduler() {
            @Override public void after(Runnable action, long delay) { purchaseHandler.postDelayed(action, delay); }
            @Override public void cancel(Runnable action) { purchaseHandler.removeCallbacks(action); }
        });
    private final List<Runnable> readyActions = new ArrayList<>();
    private final List<PluginCall> readyCalls = new ArrayList<>();

    @Override public void load() {
        client = BillingClient.newBuilder(getContext()).setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection().build();
        try { ageSignals = ViralQuizAgeSignalsPlugin.createFlow(getContext(), this::getActivity, purchaseHandler); }
        catch (RuntimeException error) { ageSignals = null; }
    }

    @Override protected void handleOnDestroy() {
        purchaseGate.cancel();
        if (ageSignals != null) ageSignals.destroy();
        purchaseHandler.removeCallbacksAndMessages(null);
        if (client != null) client.endConnection();
        for (PluginCall call : readyCalls) call.reject("billing_unavailable");
        readyCalls.clear(); readyActions.clear();
        super.handleOnDestroy();
    }

    @Override protected void handleOnPause() {
        purchaseGate.activityPaused();
        if (ageSignals != null) ageSignals.pause();
        super.handleOnPause();
    }
    @Override protected void handleOnResume() {
        super.handleOnResume();
        purchaseGate.activityResumed();
        if (ageSignals != null) ageSignals.resume();
    }

    private static boolean allowed(String id) {
        return MONTHLY.equals(id) || ANNUAL.equals(id) || PASS_3D.equals(id) || REMOVE_ADS.equals(id);
    }
    private static String productType(String id) {
        return PASS_3D.equals(id) || REMOVE_ADS.equals(id) ? BillingClient.ProductType.INAPP : BillingClient.ProductType.SUBS;
    }
    private static String purchaseMode() {
        return PURCHASE_MODES.mode();
    }
    private static boolean purchaseModeAllowed(String mode) {
        return PURCHASE_MODES.allows(mode);
    }
    private static JSArray supportedPurchaseModes() {
        JSArray modes = new JSArray();
        for (String mode : PURCHASE_MODES.supported()) modes.put(mode);
        return modes;
    }
    // Pure Java so the exact shipped build-policy matrix runs on the JVM in CI.
    // The server still authorizes each account and validates the receipt's real
    // environment. "test" cannot identify the Google account or payment method.
    static final class PurchaseModePolicy {
        private final boolean production;
        private final boolean licenseTest;
        PurchaseModePolicy(boolean production, boolean licenseTest) {
            // Gradle rejects this conflict; keep malformed binaries closed too.
            this.production = production && !licenseTest;
            this.licenseTest = licenseTest && !production;
        }
        String mode() {
            return licenseTest ? "test" : production ? "production" : "disabled";
        }
        boolean allows(String requested) {
            if (licenseTest) return "test".equals(requested);
            return production && ("production".equals(requested) || "test".equals(requested));
        }
        String[] supported() {
            return production ? new String[]{"production", "test"} :
                licenseTest ? new String[]{"test"} : new String[]{};
        }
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
        value.put("purchaseMode", purchaseMode());
        value.put("supportedPurchaseModes", supportedPurchaseModes());
        value.put("purchasesEnabled", purchaseModeAllowed(purchaseMode()));
        value.put("serverVerificationRequired", true); value.put("clientEntitlementGranted", false);
        call.resolve(value);
    }

    @PluginMethod public void queryProducts(PluginCall call) {
        whenReady(call, () -> {
            JSArray found = new JSArray();
            // Google requires separate requests for subscription and one-time products.
            queryType(call, Arrays.asList(MONTHLY, ANNUAL), BillingClient.ProductType.SUBS, found,
                () -> queryType(call, Arrays.asList(PASS_3D, REMOVE_ADS), BillingClient.ProductType.INAPP, found,
                    () -> {
                        JSObject out = new JSObject(); out.put("products", found);
                        out.put("purchaseMode", purchaseMode());
                        out.put("supportedPurchaseModes", supportedPurchaseModes());
                        out.put("purchasesEnabled", purchaseModeAllowed(purchaseMode())); out.put("entitlementGranted", false);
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
                offer.put("billingPeriod", REMOVE_ADS.equals(product.getProductId()) ? "lifetime" : "P3D");
                result.put(offer);
            }
        }
        return result;
    }

    @PluginMethod public void purchase(PluginCall call) {
        if (!purchaseModeAllowed(call.getString("billingMode"))) { call.reject("native_purchase_release_not_approved"); return; }
        String productId = call.getString("productId");
        String offerToken = call.getString("offerToken");
        String binding = call.getString("obfuscatedAccountId");
        if (!allowed(productId) || offerToken == null || offerToken.length() < 1 || offerToken.length() > 4096 ||
                binding == null || !binding.matches("[0-9a-f]{64}")) {
            call.reject("invalid_purchase_context"); return;
        }
        final long requestedAt = SystemClock.elapsedRealtime();
        final long lifecycle = purchaseGate.lifecycleRevision();
        whenReady(call, () -> {
            if (!purchaseGate.contextCurrent(lifecycle)
                    || SystemClock.elapsedRealtime() - requestedAt >= PURCHASE_CONTEXT_MAX_AGE_MS) {
                call.reject("billing_context_expired"); return;
            }
            final PurchaseGate.Attempt attempt = purchaseGate.begin(requestedAt + PURCHASE_CONTEXT_MAX_AGE_MS,
                () -> {
                    if (ageSignals != null) ageSignals.cancel();
                    call.reject("billing_context_expired");
                });
            if (attempt == null) { call.reject("purchase_already_in_progress"); return; }
            if (!purchaseGate.preparing(attempt)) return;
            try {
                // Refresh before purchase; an old cached offer must never silently change.
                QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(productId).setProductType(productType(productId)).build();
                client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder()
                    .setProductList(Collections.singletonList(product)).build(), (result, details) -> purchaseHandler.post(() -> {
                        // Every callback owns one attempt. A timeout or later attempt
                        // makes all earlier success/error callbacks inert.
                        if (!purchaseGate.preparing(attempt)) return;
                        try {
                            if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || details.getProductDetailsList().size() != 1) {
                                if (purchaseGate.abortPreparation(attempt)) call.reject("product_catalog_unavailable"); return;
                            }
                            ProductDetails detail = details.getProductDetailsList().get(0);
                            JSArray available = offers(detail); boolean matched = false;
                            for (int index = 0; index < available.length(); index++) {
                                if (offerToken.equals(available.optJSONObject(index).optString("offerToken"))) matched = true;
                            }
                            if (!productId.equals(detail.getProductId()) || !matched) {
                                if (purchaseGate.abortPreparation(attempt)) call.reject("product_offer_changed"); return;
                            }
                            BillingFlowParams.ProductDetailsParams item = BillingFlowParams.ProductDetailsParams.newBuilder()
                                .setProductDetails(detail).setOfferToken(offerToken).build();
                            BillingFlowParams params = BillingFlowParams.newBuilder()
                                .setProductDetailsParamsList(Collections.singletonList(item)).setObfuscatedAccountId(binding).build();
                            // This native guard also runs for callers that bypass
                            // the web UI. It reads Play afresh after offer matching;
                            // no JavaScript age/approval flag is accepted as proof.
                            AgePurchaseGuard.check(ageSignals, purchaseGate, attempt,
                                () -> launchPreparedPurchase(call, attempt, params),
                                () -> call.reject("age_signals_restricted"));
                        } catch (RuntimeException error) {
                            if (purchaseGate.abortPreparation(attempt)) call.reject("product_catalog_unavailable");
                        }
                    }));
            } catch (RuntimeException error) {
                if (purchaseGate.abortPreparation(attempt)) call.reject("product_catalog_unavailable");
            }
        });
    }

    private void launchPreparedPurchase(PluginCall call, PurchaseGate.Attempt attempt, BillingFlowParams params) {
        if (!purchaseGate.preparing(attempt)) return;
        if (getActivity() == null || getActivity().isFinishing() || getActivity().isDestroyed()) {
            if (purchaseGate.abortPreparation(attempt)) call.reject("billing_unavailable");
            return;
        }
        // The original checkout deadline still bounds the full catalog + age
        // chain. Once launched, the Play panel remains mutually exclusive.
        if (!purchaseGate.launch(attempt)) return;
        BillingResult launched;
        try { launched = client.launchBillingFlow(getActivity(), params); }
        catch (RuntimeException error) {
            if (purchaseGate.launchFailed(attempt)) call.reject("google_play_billing_not_ready");
            return;
        }
        JSObject out = new JSObject(); out.put("responseCode", launched.getResponseCode());
        out.put("entitlementGranted", false);
        if (launched.getResponseCode() != BillingClient.BillingResponseCode.OK) purchaseGate.launchFailed(attempt);
        call.resolve(out);
    }

    // Pure Java: the direct native purchase path is tested without a Play
    // payment, and cannot be authorized by a caller-supplied age object.
    static final class AgePurchaseGuard {
        static void check(ViralQuizAgeSignalsFlow reader, PurchaseGate gate, PurchaseGate.Attempt attempt,
                Runnable launch, Runnable rejected) {
            if (!gate.preparing(attempt)) return;
            if (reader == null) {
                if (gate.abortPreparation(attempt)) rejected.run();
                return;
            }
            reader.read(result -> {
                if (!gate.preparing(attempt)) return;
                if (!ViralQuizAgeSignalsFlow.allowsNewActivity(result)) {
                    if (gate.abortPreparation(attempt)) rejected.run();
                    return;
                }
                launch.run();
            });
        }
    }

    @PluginMethod public void restore(PluginCall call) {
        whenReady(call, () -> {
            final PurchaseGate.Attempt restoringAttempt = purchaseGate.currentAttempt();
            JSArray receipts = new JSArray();
            restoreType(call, BillingClient.ProductType.SUBS, receipts,
                () -> restoreType(call, BillingClient.ProductType.INAPP, receipts, () -> purchaseHandler.post(() -> {
                    JSObject out = new JSObject(); out.put("purchases", receipts);
                    // A successful ownership query can recover a lost payment
                    // callback only after the app has returned from Play's UI.
                    out.put("purchaseFlowFinished", purchaseGate.restoreFinished(restoringAttempt,
                        getActivity() != null && getActivity().hasWindowFocus()));
                    out.put("entitlementGranted", false); call.resolve(out);
                })));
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
        if (products.size() != 1 || !allowed(products.get(0)) || token == null || !token.matches("[!-~]{8,4096}")) return null;
        JSObject out = new JSObject(); out.put("productId", products.get(0)); out.put("purchaseToken", token);
        out.put("state", purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED ? "purchased" :
            purchase.getPurchaseState() == Purchase.PurchaseState.PENDING ? "pending" : "unspecified");
        out.put("acknowledged", purchase.isAcknowledged()); out.put("quantity", purchase.getQuantity());
        out.put("entitlementGranted", false); return out;
    }
    @Override public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        purchaseGate.purchaseUpdated();
        JSObject event = new JSObject(); event.put("responseCode", result.getResponseCode());
        event.put("cancelled", result.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED);
        JSArray receipts = new JSArray();
        if (result.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null)
            for (Purchase purchase : purchases) { JSObject safe = receipt(purchase); if (safe != null) receipts.put(safe); }
        event.put("purchases", receipts); event.put("entitlementGranted", false);
        // No logging or persistent client queue of bearer purchase tokens.
        notifyListeners("billingPurchasesChanged", event);
    }

    /** Identity-scoped purchase preparation; no Android or membership decisions. */
    static final class PurchaseGate {
        interface Clock { long now(); }
        interface Scheduler { void after(Runnable action, long delay); void cancel(Runnable action); }
        static final class Attempt {
            final long deadline;
            final Runnable expired;
            Runnable watchdog;
            boolean launched;
            boolean leftActivity;
            boolean returnedToApp;
            Attempt(long deadline, Runnable expired) { this.deadline = deadline; this.expired = expired; }
        }
        private final Clock clock;
        private final Scheduler scheduler;
        private Attempt current;
        private boolean foreground = true;
        private long lifecycleRevision;
        PurchaseGate(Clock clock, Scheduler scheduler) { this.clock = clock; this.scheduler = scheduler; }
        synchronized Attempt begin(long deadline, Runnable expired) {
            if (current != null || !foreground) return null;
            Attempt attempt = new Attempt(deadline, expired);
            attempt.watchdog = () -> timeout(attempt);
            current = attempt;
            scheduler.after(attempt.watchdog, Math.max(0, deadline - clock.now()));
            return attempt;
        }
        private synchronized void timeout(Attempt attempt) {
            if (current != attempt || attempt.launched) return;
            long remaining = attempt.deadline - clock.now();
            if (remaining > 0) { scheduler.after(attempt.watchdog, remaining); return; }
            clear();
            attempt.expired.run();
        }
        synchronized boolean preparing(Attempt attempt) {
            if (current != attempt || attempt.launched) return false;
            if (clock.now() >= attempt.deadline) { timeout(attempt); return false; }
            return true;
        }
        synchronized boolean launch(Attempt attempt) {
            if (!preparing(attempt)) return false;
            attempt.launched = true;
            scheduler.cancel(attempt.watchdog);
            return true;
        }
        synchronized boolean abortPreparation(Attempt attempt) {
            if (current != attempt || attempt.launched) return false;
            clear(); return true;
        }
        synchronized boolean launchFailed(Attempt attempt) {
            if (current != attempt || !attempt.launched) return false;
            clear(); return true;
        }
        synchronized void purchaseUpdated() {
            // An unsolicited receipt update cannot release a different preparation.
            if (current != null && current.launched) clear();
        }
        synchronized Attempt currentAttempt() { return current; }
        synchronized long lifecycleRevision() { return lifecycleRevision; }
        synchronized boolean contextCurrent(long revision) { return foreground && revision == lifecycleRevision; }
        synchronized void activityPaused() {
            foreground = false;
            lifecycleRevision++;
            if (current == null) return;
            if (current.launched) { current.leftActivity = true; current.returnedToApp = false; }
            else {
                Attempt expired = current;
                clear();
                expired.expired.run();
            }
        }
        synchronized void activityResumed() {
            foreground = true;
            if (current != null && current.launched && current.leftActivity) current.returnedToApp = true;
        }
        synchronized boolean restoreFinished(Attempt snapshot, boolean appHasFocus) {
            if (current == null) return true;
            if (current != snapshot || !current.launched || !current.returnedToApp || !appHasFocus) return false;
            clear(); return true;
        }
        synchronized void cancel() { if (current != null) clear(); }
        private void clear() { scheduler.cancel(current.watchdog); current = null; }
    }
}
