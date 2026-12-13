package com.playviralquiz.mobile;

import java.nio.ByteBuffer;
import java.util.Base64;

/** Bounds are checked before the platform decoder allocates image memory. */
final class ViralQuizShareImagePolicy {
    static final int MAX_BYTES = 4 * 1024 * 1024;
    private static final byte[] PNG = {(byte)137,80,78,71,13,10,26,10};

    static final class Image {
        final byte[] bytes;
        final int width;
        final int height;
        Image(byte[] bytes, int width, int height) {
            this.bytes = bytes; this.width = width; this.height = height;
        }
    }

    static Image decode(String encoded) {
        if (encoded == null) throw new IllegalArgumentException("share_invalid_image");
        if (encoded.startsWith("data:image/png;base64,")) encoded = encoded.substring(22);
        if (encoded.length() < 44 || encoded.length() > ((MAX_BYTES + 2L) / 3L) * 4L)
            throw new IllegalArgumentException("share_image_too_large");
        byte[] bytes;
        try { bytes = Base64.getDecoder().decode(encoded); }
        catch (IllegalArgumentException error) { throw new IllegalArgumentException("share_invalid_image"); }
        if (bytes.length < 33 || bytes.length > MAX_BYTES)
            throw new IllegalArgumentException("share_invalid_image");
        for (int i = 0; i < PNG.length; i++)
            if (bytes[i] != PNG[i]) throw new IllegalArgumentException("share_png_required");
        ByteBuffer header = ByteBuffer.wrap(bytes);
        if (header.getInt(8) != 13 || header.getInt(12) != 0x49484452)
            throw new IllegalArgumentException("share_invalid_image");
        int width = header.getInt(16), height = header.getInt(20);
        if (width < 1 || height < 1 || width > 2160 || height > 3840
                || (long) width * height > 8_294_400L)
            throw new IllegalArgumentException("share_invalid_dimensions");
        return new Image(bytes, width, height);
    }

    private ViralQuizShareImagePolicy() {}
}
