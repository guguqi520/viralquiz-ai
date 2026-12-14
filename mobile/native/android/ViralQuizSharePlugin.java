package com.playviralquiz.mobile;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.ActivityCallback;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.Comparator;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Share a bounded, locally rendered PNG through Android's normal chooser. */
@CapacitorPlugin(name = "ViralQuizShare")
public final class ViralQuizSharePlugin extends Plugin {
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private boolean busy;

    @PluginMethod public void shareImage(PluginCall call) {
        begin(call, false);
    }

    @PluginMethod public void saveImage(PluginCall call) {
        begin(call, true);
    }

    private void begin(PluginCall call, boolean save) {
        getBridge().executeOnMainThread(() -> {
            if (!ViralQuizNativeOrigin.trusted(getBridge()) || getActivity() == null
                    || getActivity().isFinishing() || !getActivity().hasWindowFocus()) {
                call.reject("share_unavailable"); return;
            }
            if (busy || files.isShutdown()) { call.reject("share_busy"); return; }
            busy = true;
            String encoded = call.getString("pngBase64");
            String title = bounded(call.getString("title"), "ViralQuiz", 120);
            String text = bounded(call.getString("text"), "", 1000);
            files.execute(() -> prepare(call, encoded, title, text, save));
        });
    }

    private static String bounded(String value, String fallback, int length) {
        if (value == null) return fallback;
        return value.substring(0, Math.min(value.length(), length));
    }

    private void prepare(PluginCall call, String encoded, String title, String text, boolean save) {
        try {
            ViralQuizShareImagePolicy.Image image = ViralQuizShareImagePolicy.decode(encoded);
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(image.bytes, 0, image.bytes.length, bounds);
            if (bounds.outWidth != image.width || bounds.outHeight != image.height)
                throw new IllegalArgumentException("share_invalid_image");
            BitmapFactory.Options sampled = new BitmapFactory.Options();
            sampled.inSampleSize = 1;
            while (((long) image.width / sampled.inSampleSize) * (image.height / sampled.inSampleSize) > 1_048_576L)
                sampled.inSampleSize *= 2;
            // Validate actual pixels with a bounded thumbnail allocation. The
            // original full-resolution PNG bytes are what the player shares.
            Bitmap decoded = BitmapFactory.decodeByteArray(image.bytes, 0, image.bytes.length, sampled);
            if (decoded == null) throw new IllegalArgumentException("share_invalid_image");
            decoded.recycle();
            File directory = new File(getContext().getCacheDir(), "vq-shares");
            if (!directory.isDirectory() && !directory.mkdirs()) throw new Exception("cache");
            File[] previous = directory.listFiles(file -> file.getName().startsWith("achievement-")
                && file.getName().endsWith(".png"));
            if (previous != null) {
                Arrays.sort(previous, Comparator.comparingLong(File::lastModified));
                long old = System.currentTimeMillis() - 86_400_000L;
                for (int i = 0; i < previous.length; i++)
                    if (previous[i].lastModified() < old || i < previous.length - 9) previous[i].delete();
            }
            File output = new File(directory, "achievement-" + UUID.randomUUID() + ".png");
            try (FileOutputStream stream = new FileOutputStream(output)) { stream.write(image.bytes); }
            Uri uri = FileProvider.getUriForFile(getContext(),
                getContext().getPackageName() + ".vqshares", output);
            getBridge().executeOnMainThread(() -> {
                try {
                    if (!ViralQuizNativeOrigin.trusted(getBridge()) || getActivity() == null
                            || getActivity().isFinishing() || !getActivity().hasWindowFocus()) {
                        busy = false; call.reject("share_unavailable"); return;
                    }
                    if (save) {
                        // Capacitor may persist call data across the document picker.
                        // Never place a multi-megabyte Base64 value in an Android Bundle.
                        call.getData().remove("pngBase64");
                        call.getData().put("_vq_save_file", output.getName());
                        Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        create.addCategory(Intent.CATEGORY_OPENABLE);
                        create.setType("image/png");
                        create.putExtra(Intent.EXTRA_TITLE, "ViralQuiz-achievement.png");
                        startActivityForResult(call, create, "saveImageResult");
                        return;
                    }
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("image/png");
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    send.putExtra(Intent.EXTRA_TITLE, title);
                    if (!text.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, text);
                    send.setClipData(ClipData.newRawUri("ViralQuiz achievement", uri));
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    Intent chooser = Intent.createChooser(send, title);
                    chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    getActivity().startActivity(chooser);
                    busy = false;
                    // Opening the chooser does not attest to social publication.
                    call.resolve(new JSObject().put("shared", true).put("method", "android_sharesheet"));
                } catch (Exception error) { busy = false; call.reject("share_unavailable"); }
            });
        } catch (IllegalArgumentException error) { fail(call, error.getMessage()); }
        catch (Exception error) { fail(call, "share_unavailable"); }
    }

    private void fail(PluginCall call, String code) {
        getBridge().executeOnMainThread(() -> { busy = false; call.reject(code); });
    }

    @ActivityCallback private void saveImageResult(PluginCall call, ActivityResult result) {
        if (call == null) { busy = false; return; }
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null
                || result.getData().getData() == null) {
            busy = false; call.resolve(new JSObject().put("saved", false).put("cancelled", true)); return;
        }
        String filename = call.getString("_vq_save_file", "");
        Uri destination = result.getData().getData();
        if (!filename.matches("achievement-[0-9a-f-]{36}\\.png") || !"content".equals(destination.getScheme())) {
            busy = false; call.reject("save_unavailable"); return;
        }
        files.execute(() -> {
            File source = new File(new File(getContext().getCacheDir(), "vq-shares"), filename);
            try {
                if (!source.isFile() || source.length() > ViralQuizShareImagePolicy.MAX_BYTES)
                    throw new Exception("missing image");
                try (FileInputStream input = new FileInputStream(source);
                        OutputStream output = getContext().getContentResolver().openOutputStream(destination, "w")) {
                    if (output == null) throw new Exception("destination");
                    byte[] buffer = new byte[8192]; int read;
                    while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
                    output.flush();
                }
                getBridge().executeOnMainThread(() -> {
                    busy = false; call.resolve(new JSObject().put("saved", true).put("cancelled", false));
                });
            } catch (Exception error) { fail(call, "save_unavailable"); }
            finally { source.delete(); }
        });
    }

    @Override protected void handleOnDestroy() { files.shutdownNow(); }
}
