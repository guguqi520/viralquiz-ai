package com.playviralquiz.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** App-private token persistence. No password, profile, or entitlement is stored. */
public final class ViralQuizSessionStore {
    private static final Object LOCK = new Object();
    private static final String PREFERENCES = "viralquiz_secure_session_v1";
    private static final String KEY_ALIAS = "com.playviralquiz.mobile.session.v1";
    static final String RECORD_KEY = "encrypted_session";
    static final String REVISION_KEY = "revision";
    private static final int MAX_TOKEN_LENGTH = 16384;
    private static final int MAX_PLAINTEXT_BYTES = 40000;
    private static final int MAX_RECORD_LENGTH = 60000;
    private final SharedPreferences preferences;
    private final String preferenceName;
    private final String keyAlias;

    public ViralQuizSessionStore(Context context) {
        this(context, PREFERENCES, KEY_ALIAS);
    }

    // Package-local constructor gives instrumented tests a separate namespace.
    ViralQuizSessionStore(Context context, String preferenceName, String keyAlias) {
        Context app = context.getApplicationContext();
        this.preferences = (app == null ? context : app)
            .getSharedPreferences(preferenceName, Context.MODE_PRIVATE);
        this.preferenceName = preferenceName;
        this.keyAlias = keyAlias;
    }

    public static final class Session {
        final String token;
        final String refresh;
        Session(String token, String refresh) {
            this.token = token;
            this.refresh = refresh;
        }
    }

    public static final class Snapshot {
        final Session session;
        final String revision;
        Snapshot(Session session, String revision) {
            this.session = session;
            this.revision = revision;
        }
    }

    public static final class StoreException extends Exception {
        final String code;
        StoreException(String code) {
            super(code);
            this.code = code;
        }
    }

    private static StoreException unavailable() {
        return new StoreException("session_storage_unavailable");
    }

    private static boolean validRevision(String value) {
        return value != null && value.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
    }

    private static void validateTokens(String token, String refresh) throws StoreException {
        if (token == null || refresh == null || token.length() > MAX_TOKEN_LENGTH
                || refresh.length() < 10 || refresh.length() > MAX_TOKEN_LENGTH
                || !token.matches("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+")) {
            throw new StoreException("session_invalid");
        }
        for (int index = 0; index < refresh.length(); index++) {
            char character = refresh.charAt(index);
            if (character <= 0x20 || character >= 0x7f) throw new StoreException("session_invalid");
        }
    }

    private String revisionLocked() throws StoreException {
        String revision = preferences.getString(REVISION_KEY, null);
        if (revision == null && !preferences.contains(RECORD_KEY)) {
            revision = UUID.randomUUID().toString();
            if (!preferences.edit().putString(REVISION_KEY, revision).commit()) throw unavailable();
        }
        if (!validRevision(revision)) throw unavailable();
        return revision;
    }

    private void compareRevisionLocked(String expected, String current) throws StoreException {
        if (!validRevision(expected) || !expected.equals(current)) {
            throw new StoreException("session_conflict");
        }
    }

    private SecretKey keyLocked(boolean create) throws Exception {
        KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
        keys.load(null);
        if (keys.containsAlias(keyAlias)) {
            java.security.Key key = keys.getKey(keyAlias, null);
            if (!(key instanceof SecretKey)) throw unavailable();
            return (SecretKey) key;
        }
        // A missing key for an existing ciphertext is an error, not a reason
        // to silently replace the key or discard the user's saved session.
        if (!create || preferences.contains(RECORD_KEY)) throw unavailable();
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(keyAlias,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .build());
        return generator.generateKey();
    }

    private byte[] additionalData(String revision) {
        return ("viralquiz-session-v1|" + preferenceName + "|" + revision).getBytes(StandardCharsets.UTF_8);
    }

    public Snapshot load() throws StoreException {
        synchronized (LOCK) {
            try {
                String revision = revisionLocked();
                String record = preferences.getString(RECORD_KEY, null);
                if (record == null) return new Snapshot(null, revision);
                if (record.length() > MAX_RECORD_LENGTH) throw unavailable();
                String[] parts = record.split("\\.", -1);
                if (parts.length != 3 || !"v1".equals(parts[0])) throw unavailable();
                byte[] iv = Base64.decode(parts[1], Base64.NO_WRAP);
                byte[] ciphertext = Base64.decode(parts[2], Base64.NO_WRAP);
                if (iv.length != 12 || ciphertext.length < 16 || ciphertext.length > MAX_PLAINTEXT_BYTES + 16) {
                    throw unavailable();
                }
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, keyLocked(false), new GCMParameterSpec(128, iv));
                cipher.updateAAD(additionalData(revision));
                byte[] plaintext = cipher.doFinal(ciphertext);
                JSONObject value;
                try {
                    value = new JSONObject(new String(plaintext, StandardCharsets.UTF_8));
                } finally {
                    java.util.Arrays.fill(plaintext, (byte) 0);
                }
                if (value.length() != 2 || !(value.opt("token") instanceof String)
                        || !(value.opt("refresh") instanceof String)) throw unavailable();
                String token = value.getString("token"), refresh = value.getString("refresh");
                validateTokens(token, refresh);
                return new Snapshot(new Session(token, refresh), revision);
            } catch (Exception error) {
                // Do not log exceptions, ciphertext, or tokens. A failed load
                // leaves the durable record intact; an explicit clear recovers it.
                throw unavailable();
            }
        }
    }

    public String save(String token, String refresh, String expectedRevision) throws StoreException {
        validateTokens(token, refresh);
        synchronized (LOCK) {
            try {
                String current = revisionLocked();
                compareRevisionLocked(expectedRevision, current);
                String next = UUID.randomUUID().toString();
                JSONObject value = new JSONObject();
                value.put("token", token);
                value.put("refresh", refresh);
                byte[] plaintext = value.toString().getBytes(StandardCharsets.UTF_8);
                if (plaintext.length > MAX_PLAINTEXT_BYTES) throw new StoreException("session_invalid");
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, keyLocked(true));
                cipher.updateAAD(additionalData(next));
                byte[] ciphertext;
                try {
                    ciphertext = cipher.doFinal(plaintext);
                } finally {
                    java.util.Arrays.fill(plaintext, (byte) 0);
                }
                byte[] iv = cipher.getIV();
                if (iv == null || iv.length != 12) throw unavailable();
                String record = "v1." + Base64.encodeToString(iv, Base64.NO_WRAP) + "."
                    + Base64.encodeToString(ciphertext, Base64.NO_WRAP);
                if (!preferences.edit().putString(RECORD_KEY, record).putString(REVISION_KEY, next).commit()) {
                    throw unavailable();
                }
                return next;
            } catch (StoreException error) {
                throw error;
            } catch (Exception error) {
                throw unavailable();
            }
        }
    }

    public String clear() throws StoreException {
        return clear(null);
    }

    /** A conditional clear is used for delayed invalid-refresh responses. */
    public String clear(String expectedRevision) throws StoreException {
        synchronized (LOCK) {
            try {
                if (expectedRevision != null) compareRevisionLocked(expectedRevision, revisionLocked());
                String next = UUID.randomUUID().toString();
                if (!preferences.edit().remove(RECORD_KEY).putString(REVISION_KEY, next).commit()) {
                    throw unavailable();
                }
                return next;
            } catch (StoreException error) {
                throw error;
            } catch (Exception error) {
                throw unavailable();
            }
        }
    }
}
