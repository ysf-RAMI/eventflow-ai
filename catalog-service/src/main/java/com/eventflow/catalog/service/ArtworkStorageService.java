package com.eventflow.catalog.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Local-filesystem artwork storage for event posters.
 *
 * <p>Keys are immutable and content-addressed:
 * {@code events/<event-uuid>/<sha256-8>.<ext>}. Re-uploading identical bytes
 * reuses the same key; new artwork always gets a new key, so the artwork URL
 * (which embeds the key hash) changes and caches never serve stale images.
 *
 * <p>Validation never trusts the client content type or filename: magic
 * bytes identify the real format, ImageIO must decode the image, and
 * dimensions are bounded to stop decompression bombs. Keys can only ever be
 * produced by {@link #save} — the client never supplies a path — and
 * {@link #resolve} additionally rejects traversal for defence in depth.
 */
@Service
public class ArtworkStorageService {

    private static final long MAX_BYTES = 5L * 1024 * 1024; // 5 MB
    private static final int MAX_DIMENSION = 4096;
    private static final long MAX_PIXELS = 16_777_216L; // 16 MP

    /** Detected format -> canonical extension + expected MIME. */
    private enum Format {
        PNG("png", "image/png", new byte[]{(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A}),
        JPEG("jpg", "image/jpeg", new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF}),
        WEBP("webp", "image/webp", "RIFF".getBytes());

        final String ext;
        final String mime;
        final byte[] magic;

        Format(String ext, String mime, byte[] magic) {
            this.ext = ext;
            this.mime = mime;
            this.magic = magic;
        }
    }

    private static final Map<String, Format> BY_MIME = Map.of(
            "image/png", Format.PNG,
            "image/jpeg", Format.JPEG,
            "image/webp", Format.WEBP
    );

    private static final Set<String> SERVABLE_EXTENSIONS = Set.of("png", "jpg", "jpeg", "webp");

    private final Path root;

    public ArtworkStorageService(@Value("${eventflow.artwork.dir:./data/eventflow-media}") String dir) {
        this.root = Path.of(dir).toAbsolutePath().normalize();
    }

    /**
     * Validate and store artwork; returns the immutable object key.
     * Throws {@link IllegalArgumentException} with a user-meaningful message.
     */
    public String save(UUID eventId, MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Artwork file is required");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new IllegalArgumentException("Artwork must be 5 MB or smaller");
        }
        String declared = file.getContentType() == null ? "" : file.getContentType().toLowerCase();
        Format expected = BY_MIME.get(declared);
        if (expected == null) {
            throw new IllegalArgumentException("Artwork must be PNG, JPEG or WebP");
        }

        byte[] bytes = file.getBytes();
        Format actual = detect(bytes);
        if (actual == null) {
            throw new IllegalArgumentException("File content is not a valid PNG, JPEG or WebP image");
        }
        if (actual != expected) {
            throw new IllegalArgumentException(
                    "File content does not match the declared type " + declared);
        }
        validateImage(bytes, actual);

        String version = sha256Hex(bytes).substring(0, 12);
        String key = "events/" + eventId + "/" + version + "." + actual.ext;
        Path target = resolve(key);
        Files.createDirectories(target.getParent());
        Path tmp = target.resolveSibling(target.getFileName() + ".tmp");
        Files.write(tmp, bytes);
        try {
            Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(tmp);
        }
        return key;
    }

    /** Bytes for a stored key, or null when absent. */
    public byte[] load(String key) throws IOException {
        Path path = resolve(key);
        if (!Files.isRegularFile(path)) {
            return null;
        }
        return Files.readAllBytes(path);
    }

    public String contentTypeOf(String key) {
        String ext = extensionOf(key);
        return switch (ext) {
            case "png" -> "image/png";
            case "jpg", "jpeg" -> "image/jpeg";
            case "webp" -> "image/webp";
            default -> "application/octet-stream";
        };
    }

    public void delete(String key) throws IOException {
        Files.deleteIfExists(resolve(key));
    }

    /** Short version token for cache-busting URLs — derived from the immutable key. */
    public static String versionOf(String key) {
        String name = key.substring(key.lastIndexOf('/') + 1);
        int dot = name.lastIndexOf('.');
        return dot < 0 ? name : name.substring(0, dot);
    }

    /** Identify the real format from magic bytes; WebP additionally needs "WEBP" at offset 8. */
    static Format detect(byte[] bytes) {
        if (bytes == null) return null;
        for (Format f : Format.values()) {
            if (startsWith(bytes, f.magic)) {
                if (f == Format.WEBP) {
                    // RIFF....WEBP
                    if (bytes.length < 12 || bytes[8] != 'W' || bytes[9] != 'E'
                            || bytes[10] != 'B' || bytes[11] != 'P') {
                        return null;
                    }
                }
                return f;
            }
        }
        return null;
    }

    private static boolean startsWith(byte[] data, byte[] prefix) {
        if (data.length < prefix.length) return false;
        for (int i = 0; i < prefix.length; i++) {
            if (data[i] != prefix[i]) return false;
        }
        return true;
    }

    /** Decode with ImageIO and bound dimensions — blocks malformed files and pixel bombs. */
    private static void validateImage(byte[] bytes, Format format) throws IOException {
        BufferedImage img;
        try {
            img = ImageIO.read(new ByteArrayInputStream(bytes));
        } catch (IOException | RuntimeException ex) {
            throw new IllegalArgumentException("Image could not be decoded", ex);
        }
        if (img == null) {
            throw new IllegalArgumentException("Image could not be decoded");
        }
        int w = img.getWidth();
        int h = img.getHeight();
        if (w <= 0 || h <= 0 || w > MAX_DIMENSION || h > MAX_DIMENSION
                || (long) w * h > MAX_PIXELS) {
            throw new IllegalArgumentException(
                    "Image dimensions are outside the allowed range (max "
                            + MAX_DIMENSION + "px per side, " + MAX_PIXELS / 1_000_000 + " MP)");
        }
    }

    private static String sha256Hex(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    /** Resolve a key under root, rejecting anything that escapes it. */
    private Path resolve(String key) {
        if (key == null || key.isBlank() || key.contains("..") || key.startsWith("/") || key.startsWith("\\")) {
            throw new IllegalArgumentException("Invalid artwork key");
        }
        Path path = root.resolve(key).normalize();
        if (!path.startsWith(root)) {
            throw new IllegalArgumentException("Invalid artwork key");
        }
        return path;
    }

    private static String extensionOf(String key) {
        int dot = key.lastIndexOf('.');
        return dot < 0 ? "" : key.substring(dot + 1).toLowerCase();
    }

    public static boolean isServableExtension(String key) {
        return SERVABLE_EXTENSIONS.contains(extensionOf(key));
    }
}
