package com.playviralquiz.mobile;

import java.util.Map;

/** Product promise: a refusal/unknown choice never falls back to limited ads. */
final class ViralQuizConsentPolicy {
    private static final int GOOGLE_VENDOR = 755;
    private static final int[] PURPOSES = {1, 2, 3, 4, 7, 9, 10};

    private ViralQuizConsentPolicy() {}

    static boolean allows(Map<String, ?> values, boolean notRequired, boolean obtained) {
        if (values == null || (!notRequired && !obtained)) return false;
        Object applies = values.get("IABTCF_gdprApplies");
        if (!(applies instanceof Integer) || ((Integer) applies != 0 && (Integer) applies != 1)) return false;
        // A different applicable privacy framework needs its own acceptance.
        // Do not interpret an unknown state/GPP section as permission to serve.
        Object sections = values.get("IABGPP_GppSID");
        if (sections != null && !"-1".equals(sections) && !"2".equals(sections)) return false;
        Object usPrivacy = values.get("IABUSPrivacy_String");
        if (usPrivacy != null && !"1---".equals(usPrivacy)) return false;
        boolean hasChoice = nonempty(values.get("IABTCF_TCString"))
            || nonempty(values.get("IABTCF_PurposeConsents")) || nonempty(values.get("IABTCF_VendorConsents"));
        if ((Integer) applies == 0 && notRequired && !hasChoice) return true;
        if ((Integer) applies == 1 && !obtained) return false;
        // Retained refusals remain restrictive even after a region change.
        Object tc = values.get("IABTCF_TCString");
        if (!(tc instanceof String) || !((String) tc).matches("[A-Za-z0-9_.-]{20,4096}")) return false;
        if (!bit(values.get("IABTCF_VendorConsents"), GOOGLE_VENDOR)) return false;
        for (int purpose : PURPOSES) {
            if (!bit(values.get("IABTCF_PurposeConsents"), purpose)) return false;
            boolean flexible = purpose == 2 || purpose == 7 || purpose == 9 || purpose == 10;
            Object raw = values.get("IABTCF_PublisherRestrictions" + purpose);
            char restriction = '-';
            if (raw != null) {
                if (!(raw instanceof String) || !((String) raw).matches("[012]{755,16384}")) return false;
                restriction = ((String) raw).charAt(GOOGLE_VENDOR - 1);
                if (restriction == '0' || (!flexible && restriction == '2')) return false;
            }
            if (flexible && restriction != '1'
                    && (!bit(values.get("IABTCF_PurposeLegitimateInterests"), purpose)
                        || !bit(values.get("IABTCF_VendorLegitimateInterests"), GOOGLE_VENDOR))) return false;
        }
        return true;
    }

    private static boolean nonempty(Object value) {
        return value != null && (!(value instanceof String) || !((String) value).isEmpty());
    }

    private static boolean bit(Object value, int id) {
        return value instanceof String && ((String) value).length() <= 16384
            && ((String) value).matches("[01]+") && ((String) value).length() >= id
            && ((String) value).charAt(id - 1) == '1';
    }
}
