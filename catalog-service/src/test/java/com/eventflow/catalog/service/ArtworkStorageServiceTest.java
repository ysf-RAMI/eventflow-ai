package com.eventflow.catalog.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ArtworkStorageServiceTest {

    @TempDir
    Path dir;

    private ArtworkStorageService storage;
    private UUID eventId;

    @BeforeEach
    void setUp() {
        storage = new ArtworkStorageService(dir.toString());
        eventId = UUID.randomUUID();
    }

    private static byte[] png(int w, int h) throws IOException {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return out.toByteArray();
    }

    private static byte[] jpeg(int w, int h) throws IOException {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "jpeg", out);
        return out.toByteArray();
    }

    private static byte[] webp() throws IOException {
        return ArtworkStorageServiceTest.class.getResourceAsStream("/test-image.webp").readAllBytes();
    }

    private static MockMultipartFile file(String name, String mime, byte[] bytes) {
        return new MockMultipartFile("file", name, mime, bytes);
    }

    // ---- happy paths -----------------------------------------------------

    @Test
    void savesValidPng() throws Exception {
        byte[] bytes = png(64, 64);
        String key = storage.save(eventId, file("a.png", "image/png", bytes));
        assertTrue(key.startsWith("events/" + eventId + "/"));
        assertTrue(key.endsWith(".png"));
        assertArrayEquals(bytes, storage.load(key));
        assertEquals("image/png", storage.contentTypeOf(key));
    }

    @Test
    void savesValidJpeg() throws Exception {
        byte[] bytes = jpeg(64, 64);
        String key = storage.save(eventId, file("a.jpg", "image/jpeg", bytes));
        assertTrue(key.endsWith(".jpg"));
        assertEquals("image/jpeg", storage.contentTypeOf(key));
        assertArrayEquals(bytes, storage.load(key));
    }

    @Test
    void savesValidWebp() throws Exception {
        byte[] bytes = webp();
        String key = storage.save(eventId, file("a.webp", "image/webp", bytes));
        assertTrue(key.endsWith(".webp"));
        assertEquals("image/webp", storage.contentTypeOf(key));
        assertArrayEquals(bytes, storage.load(key));
    }

    @Test
    void identicalContentReusesImmutableKey() throws Exception {
        byte[] bytes = png(32, 32);
        String k1 = storage.save(eventId, file("a.png", "image/png", bytes));
        String k2 = storage.save(eventId, file("b.png", "image/png", bytes));
        assertEquals(k1, k2);
    }

    @Test
    void differentContentGetsNewKey() throws Exception {
        String k1 = storage.save(eventId, file("a.png", "image/png", png(32, 32)));
        String k2 = storage.save(eventId, file("b.png", "image/png", png(48, 48)));
        assertFalse(k1.equals(k2));
    }

    // ---- validation failures ---------------------------------------------

    @Test
    void rejectsMissingFile() {
        assertThrows(IllegalArgumentException.class,
                () -> storage.save(eventId, file("a.png", "image/png", new byte[0])));
    }

    @Test
    void rejectsUnsupportedDeclaredType() throws Exception {
        MockMultipartFile gif = file("a.gif", "image/gif", png(8, 8));
        assertThrows(IllegalArgumentException.class, () -> storage.save(eventId, gif));
    }

    @Test
    void rejectsInvalidSignature() {
        byte[] notImage = "definitely not an image".getBytes();
        assertThrows(IllegalArgumentException.class,
                () -> storage.save(eventId, file("a.png", "image/png", notImage)));
    }

    @Test
    void rejectsMimeSpoofing() throws Exception {
        // PNG bytes declared as JPEG must fail the content/declared-type match.
        byte[] pngBytes = png(16, 16);
        assertThrows(IllegalArgumentException.class,
                () -> storage.save(eventId, file("a.jpg", "image/jpeg", pngBytes)));
    }

    @Test
    void rejectsOversizedFile() {
        byte[] big = new byte[5 * 1024 * 1024 + 1];
        System.arraycopy(pngHeader(), 0, big, 0, pngHeader().length);
        assertThrows(IllegalArgumentException.class,
                () -> storage.save(eventId, file("big.png", "image/png", big)));
    }

    private static byte[] pngHeader() {
        return new byte[]{(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};
    }

    @Test
    void rejectsExcessiveDimensions() throws Exception {
        // Wide-but-thin image stays under the byte limit yet exceeds MAX_DIMENSION.
        byte[] wide = png(5000, 4);
        assertTrue(wide.length < 5 * 1024 * 1024);
        assertThrows(IllegalArgumentException.class,
                () -> storage.save(eventId, file("wide.png", "image/png", wide)));
    }

    @Test
    void rejectsMalformedImageWithValidMagic() {
        // PNG signature followed by garbage — ImageIO cannot decode it.
        byte[] bad = new byte[64];
        System.arraycopy(pngHeader(), 0, bad, 0, pngHeader().length);
        assertThrows(IllegalArgumentException.class,
                () -> storage.save(eventId, file("bad.png", "image/png", bad)));
    }

    // ---- path traversal / key safety --------------------------------------

    @Test
    void rejectsTraversalKeys() throws Exception {
        assertThrows(IllegalArgumentException.class, () -> storage.load("../etc/passwd"));
        assertThrows(IllegalArgumentException.class, () -> storage.load("events/../../x.png"));
        assertThrows(IllegalArgumentException.class, () -> storage.load("/absolute/path.png"));
        assertThrows(IllegalArgumentException.class, () -> storage.load(null));
        assertThrows(IllegalArgumentException.class, () -> storage.load("  "));
        // Literal ".." sequences are rejected outright.
        assertThrows(IllegalArgumentException.class, () -> storage.load("events/..\\u0308/x.png"));
        assertThrows(IllegalArgumentException.class, () -> storage.load("events/..%2fx.png"));
        // URL-encoded traversal is not decoded by Path — it resolves to a
        // literal in-root segment that simply does not exist (null, no escape).
        assertEquals(null, storage.load("events/%2e%2e/x.png"));
        // Platform-dependent: on Windows a drive letter is an absolute path and
        // is rejected outright; on Linux it resolves to a literal in-root
        // segment that does not exist (null).
        try {
            assertNull(storage.load("C:\\windows\\system32\\x.png"));
        } catch (IllegalArgumentException expectedOnWindows) {
            // rejected as an absolute path
        }
    }

    @Test
    void deleteRemovesStoredFile() throws Exception {
        String key = storage.save(eventId, file("a.png", "image/png", png(8, 8)));
        storage.delete(key);
        assertEquals(null, storage.load(key));
    }

    @Test
    void loadMissingKeyReturnsNull() throws Exception {
        assertEquals(null, storage.load("events/" + eventId + "/nonexistent.png"));
    }

    @Test
    void versionTokenComesFromImmutableKey() throws Exception {
        String key = storage.save(eventId, file("a.png", "image/png", png(8, 8)));
        String version = ArtworkStorageService.versionOf(key);
        assertFalse(version.isBlank());
        assertFalse(version.contains("."));
    }

    @Test
    void filesAreStoredInsideRootOnly() throws Exception {
        String key = storage.save(eventId, file("a.png", "image/png", png(8, 8)));
        Path resolved = dir.resolve(key).normalize();
        assertTrue(resolved.startsWith(dir.toAbsolutePath().normalize()));
        assertTrue(Files.isRegularFile(resolved));
    }
}
