package net.bananemdnsa.kjslab.web;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class KubeJsFilesTest {
    @TempDir
    Path gameDir;
    Path root;
    Path trash;
    Path historyDir;
    MutableClock clock;
    KubeJsFiles files;

    @BeforeEach
    void setUp() {
        root = gameDir.resolve("kubejs");
        trash = gameDir.resolve("kjslab/trash");
        historyDir = gameDir.resolve("kjslab/history");
        clock = new MutableClock(Instant.parse("2026-11-27T12:00:00Z"));
        files = new KubeJsFiles(root, trash, historyDir, clock);
    }

    /** Moves on by a second after every read, so each save gets its own version name. */
    static final class MutableClock extends Clock {
        Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            Instant current = now;
            now = now.plusSeconds(1);
            return current;
        }
    }

    private void save(String path, String content) throws IOException {
        files.write(path, content.getBytes(StandardCharsets.UTF_8));
    }

    private List<String> versionTexts(String path) throws IOException {
        return files.versions(path).stream().map(version -> {
            try {
                return files.readVersion(path, version.id());
            } catch (IOException e) {
                throw new RuntimeException(e);
            }
        }).toList();
    }

    private int status(ThrowingRunnable action) {
        return assertThrows(HttpError.class, action::run).status;
    }

    interface ThrowingRunnable {
        void run() throws IOException;
    }

    @Test
    void writesAndReadsInsideKubeJs() throws IOException {
        files.write("server_scripts/recipes.js", "// hi".getBytes(StandardCharsets.UTF_8));
        assertEquals("// hi", files.read("server_scripts/recipes.js"));
        assertTrue(files.list().contains(new KubeJsFiles.Entry("server_scripts", true)));
        assertTrue(files.list().contains(new KubeJsFiles.Entry("server_scripts/recipes.js", false)));
    }

    @Test
    void refusesPathsOutsideKubeJs() throws IOException {
        files.write("a.js", new byte[0]);
        assertEquals(403, status(() -> files.read("../options.txt")));
        assertEquals(403, status(() -> files.createFile("../evil.js")));
        assertEquals(403, status(() -> files.createFolder("..")));
        assertEquals(403, status(() -> files.delete(".")));
        assertEquals(403, status(() -> files.move("a.js", "../../a.js")));
    }

    @Test
    void refusesNewNamesThatBreakOnWindows() throws IOException {
        // Windows devices (with or without an extension), characters it forbids, a trailing dot or space.
        for (String name : List.of("server_scripts/CON.js", "server_scripts/nul.json", "server_scripts/com1.js",
                "server_scripts/LPT9.txt", "server_scripts/aux", "server_scripts/a:b.js", "server_scripts/a?.js",
                "server_scripts/a*.js", "server_scripts/a|b.js", "server_scripts/a\"b.js", "server_scripts/a<b>.js",
                "server_scripts/x.js.", "server_scripts/x.js ", "prn/x.js")) {
            assertEquals(400, status(() -> files.write(name, new byte[0])), name);
        }
        assertEquals(400, status(() -> files.createFolder("server_scripts/con")));
        files.write("server_scripts/a.js", new byte[0]);
        assertEquals(400, status(() -> files.move("server_scripts/a.js", "server_scripts/NUL.js")));
        // Names that only look similar are fine.
        files.write("server_scripts/console.js", new byte[0]);
        files.write("server_scripts/com10.js", new byte[0]);
        files.write("server_scripts/connect.js", new byte[0]);
    }

    @Test
    void refusesFileTypesTheEditorCannotOpen() {
        assertEquals(415, status(() -> files.createFile("textures/stone.png")));
        assertEquals(415, status(() -> files.createFile("noextension")));
    }

    @Test
    void animationMetadataBesideATextureIsAnEditableFile() throws IOException {
        files.createFile("assets/kubejs/textures/block/ruby.png.mcmeta");
        files.write("assets/kubejs/textures/block/ruby.png.mcmeta", "{\"animation\":{}}".getBytes(StandardCharsets.UTF_8));
        assertEquals("{\"animation\":{}}", files.read("assets/kubejs/textures/block/ruby.png.mcmeta"));
    }

    @Test
    void picturesUnderAssetsAreReadAndWrittenAsBytes() throws IOException {
        java.awt.image.BufferedImage image = new java.awt.image.BufferedImage(16, 16, java.awt.image.BufferedImage.TYPE_INT_ARGB);
        image.setRGB(3, 4, 0xffff0000);
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(image, "png", out);
        byte[] png = out.toByteArray();

        files.writeAsset("assets/kubejs/textures/item/ruby.png", png);
        assertArrayEquals(png, files.readAsset("assets/kubejs/textures/item/ruby.png"));
        assertEquals(400, status(() -> files.writeAsset("assets/kubejs/textures/item/bad.png", "no".getBytes(StandardCharsets.UTF_8))));
        assertEquals(415, status(() -> files.writeAsset("server_scripts/ruby.png", png)));
        assertEquals(415, status(() -> files.writeAsset("assets/kubejs/ruby.js", png)));
        assertEquals(403, status(() -> files.readAsset("../assets/x.png")));
        assertEquals(404, status(() -> files.readAsset("assets/kubejs/textures/item/none.png")));
    }

    @Test
    void soundsUnderAssetsMustBeOgg() throws IOException {
        byte[] ogg = "OggS-and-the-rest".getBytes(StandardCharsets.UTF_8);
        files.writeAsset("assets/kubejs/sounds/song.ogg", ogg);
        assertArrayEquals(ogg, files.readAsset("assets/kubejs/sounds/song.ogg"));
        assertEquals(400, status(() -> files.writeAsset("assets/kubejs/sounds/bad.ogg", "RIFFwave".getBytes(StandardCharsets.UTF_8))));
        assertEquals(415, status(() -> files.writeAsset("assets/kubejs/sounds/song.mp3", ogg)));
    }

    @Test
    void createNeverOverwrites() throws IOException {
        files.write("a.js", "keep".getBytes(StandardCharsets.UTF_8));
        assertEquals(409, status(() -> files.createFile("a.js")));
        assertEquals("keep", files.read("a.js"));

        files.createFolder("lib");
        assertEquals(409, status(() -> files.createFolder("lib")));
    }

    @Test
    void movesFilesAndFoldersButNeverOntoSomething() throws IOException {
        files.write("server_scripts/a.js", "a".getBytes(StandardCharsets.UTF_8));
        files.write("server_scripts/b.js", "b".getBytes(StandardCharsets.UTF_8));

        assertEquals(409, status(() -> files.move("server_scripts/a.js", "server_scripts/b.js")));
        assertEquals(415, status(() -> files.move("server_scripts/a.js", "server_scripts/a.png")));

        files.move("server_scripts/a.js", "server_scripts/sub/renamed.js");
        assertEquals("a", files.read("server_scripts/sub/renamed.js"));

        assertEquals(400, status(() -> files.move("server_scripts", "server_scripts/sub/inner")));
        files.move("server_scripts/sub", "moved");
        assertEquals("a", files.read("moved/renamed.js"));
    }

    @Test
    void deleteMovesIntoTheTrashOutsideKubeJs() throws IOException {
        files.write("server_scripts/old.js", "old".getBytes(StandardCharsets.UTF_8));
        files.delete("server_scripts");

        assertFalse(Files.exists(root.resolve("server_scripts")));
        try (Stream<Path> walk = Files.walk(trash)) {
            List<Path> trashed = walk.filter(path -> path.endsWith("server_scripts/old.js")).toList();
            assertEquals(1, trashed.size());
            assertEquals("old", Files.readString(trashed.get(0)));
            assertFalse(trashed.get(0).startsWith(root));
        }
        assertEquals(404, status(() -> files.delete("server_scripts")));
    }

    @Test
    void savingKeepsThePreviousVersionNewestFirst() throws IOException {
        save("a.js", "one");
        assertTrue(files.versions("a.js").isEmpty());
        save("a.js", "two");
        save("a.js", "three");
        assertEquals(List.of("two", "one"), versionTexts("a.js"));
        assertFalse(historyDir.startsWith(root));
    }

    @Test
    void unchangedSavesAddNoVersion() throws IOException {
        save("a.js", "one");
        save("a.js", "two");
        save("a.js", "two");
        assertEquals(List.of("one"), versionTexts("a.js"));
    }

    @Test
    void oldVersionsArePrunedButTheNewestStay() throws IOException {
        save("a.js", "v0");
        for (int i = 1; i <= 30; i++) {
            save("a.js", "v" + i);
        }
        // All 30 are younger than the limit, so all stay.
        assertEquals(30, files.versions("a.js").size());

        clock.now = clock.now.plus(Duration.ofDays(40));
        save("a.js", "late");
        List<String> kept = versionTexts("a.js");
        assertEquals(FileHistory.KEEP_AT_LEAST, kept.size());
        assertEquals("v30", kept.get(0));
    }

    @Test
    void configuredLimitsReplaceTheDefaults() throws IOException {
        files = new KubeJsFiles(root, trash, historyDir, clock, 3, Duration.ofDays(1));
        save("a.js", "v0");
        for (int i = 1; i <= 6; i++) {
            save("a.js", "v" + i);
        }
        clock.now = clock.now.plus(Duration.ofDays(2));
        save("a.js", "late");
        assertEquals(List.of("v6", "v5", "v4"), versionTexts("a.js"));
    }

    @Test
    void oldTrashIsEmptiedAndNewTrashStays() throws IOException {
        files.write("old.js", "old".getBytes(StandardCharsets.UTF_8));
        files.delete("old.js");
        clock.now = clock.now.plus(Duration.ofDays(10));
        files.write("new.js", "new".getBytes(StandardCharsets.UTF_8));
        files.delete("new.js");

        assertEquals(1, files.emptyTrashOlderThan(Duration.ofDays(5)));
        List<KubeJsFiles.TrashEntry> left = files.listTrash();
        assertEquals(1, left.size());
        assertEquals("new.js", left.get(0).path());
    }

    @Test
    void historyFollowsRenamesOfFilesAndFolders() throws IOException {
        save("server_scripts/a.js", "one");
        save("server_scripts/a.js", "two");
        files.move("server_scripts/a.js", "server_scripts/b.js");
        assertEquals(List.of("one"), versionTexts("server_scripts/b.js"));
        assertTrue(files.versions("server_scripts/a.js").isEmpty());

        files.move("server_scripts", "scripts");
        assertEquals(List.of("one"), versionTexts("scripts/b.js"));
    }

    @Test
    void versionIdsCannotLeaveTheHistory() throws IOException {
        save("a.js", "one");
        save("a.js", "two");
        assertEquals(400, status(() -> files.readVersion("a.js", "../../kubejs/a.js")));
        assertEquals(404, status(() -> files.readVersion("a.js", "20000101-000000-000")));
        assertEquals(403, status(() -> files.versions("../a.js")));
    }

    @Test
    void restoresFromTheTrashWithItsHistory() throws IOException {
        save("server_scripts/a.js", "one");
        save("server_scripts/a.js", "two");
        files.delete("server_scripts/a.js");

        List<KubeJsFiles.TrashEntry> entries = files.listTrash();
        assertEquals(1, entries.size());
        assertEquals("server_scripts/a.js", entries.get(0).path());
        assertFalse(entries.get(0).dir());

        assertEquals("server_scripts/a.js", files.restoreFromTrash(entries.get(0).id(), null));
        assertEquals("two", files.read("server_scripts/a.js"));
        assertEquals(List.of("one"), versionTexts("server_scripts/a.js"));
        assertTrue(files.listTrash().isEmpty());
    }

    @Test
    void restoreNeverOverwritesButCanTakeAnotherName() throws IOException {
        save("lib/a.js", "old");
        files.delete("lib");
        save("lib/a.js", "new");

        String id = files.listTrash().get(0).id();
        assertTrue(files.listTrash().get(0).dir());
        assertEquals(409, status(() -> files.restoreFromTrash(id, null)));
        assertEquals("lib_old", files.restoreFromTrash(id, "lib_old"));
        assertEquals("old", files.read("lib_old/a.js"));
        assertEquals("new", files.read("lib/a.js"));
        assertEquals(400, status(() -> files.restoreFromTrash("../history", null)));
    }

    @Test
    void checkedWriteRefusesFilesChangedOnDisk() throws IOException {
        save("a.js", "one");
        String hash = files.readWithHash("a.js").hash();

        Files.writeString(root.resolve("a.js"), "changed elsewhere");
        assertEquals(412, status(() -> files.write("a.js", "mine".getBytes(StandardCharsets.UTF_8), hash)));
        assertEquals("changed elsewhere", files.read("a.js"));

        String now = files.readWithHash("a.js").hash();
        String saved = files.write("a.js", "mine".getBytes(StandardCharsets.UTF_8), now);
        assertEquals(files.readWithHash("a.js").hash(), saved);
    }

    @Test
    void checkedWriteNoticesDeletedAndNewFiles() throws IOException {
        save("a.js", "one");
        String hash = files.readWithHash("a.js").hash();
        Files.delete(root.resolve("a.js"));
        assertEquals(412, status(() -> files.write("a.js", new byte[0], hash)));
        files.write("a.js", new byte[0], KubeJsFiles.MISSING);

        Files.writeString(root.resolve("b.js"), "appeared");
        assertEquals(412, status(() -> files.write("b.js", new byte[0], KubeJsFiles.MISSING)));
    }

    @Test
    void hashesReportChangesAndMissingFiles() throws IOException {
        save("a.js", "one");
        String before = files.hashes(List.of("a.js")).get("a.js");
        Files.writeString(root.resolve("a.js"), "two");
        String after = files.hashes(List.of("a.js", "gone.js")).get("a.js");
        assertFalse(before.equals(after));
        assertEquals(KubeJsFiles.MISSING, files.hashes(List.of("gone.js")).get("gone.js"));
        assertEquals(403, status(() -> files.hashes(List.of("../options.txt"))));
    }

    @Test
    void searchFindsEveryLineInEveryEditableFile() throws IOException {
        save("server_scripts/a.js", "event.remove({ output: 'minecraft:stick' })\nlet x = 'Minecraft:STICK'");
        save("server_scripts/b.js", "nothing here");
        save("config/c.json", "{\"item\": \"minecraft:stick\"}");
        java.util.regex.Pattern pattern = java.util.regex.Pattern.compile(java.util.regex.Pattern.quote("minecraft:stick"),
                java.util.regex.Pattern.CASE_INSENSITIVE);
        KubeJsFiles.SearchResult result = files.search(pattern, 100);
        assertEquals(3, result.matches().size(), result.toString());
        assertEquals(2, result.files());
        KubeJsFiles.Match first = result.matches().stream()
                .filter(m -> m.path().equals("server_scripts/a.js") && m.line() == 1).findFirst().orElseThrow();
        assertEquals(25, first.column());
        assertEquals(15, first.length());
        assertEquals(1, files.search(pattern, 1).matches().size());
        assertTrue(files.search(pattern, 1).truncated());
        // A pattern that can match nothing must not loop.
        assertEquals(0, files.search(java.util.regex.Pattern.compile("z*"), 100).matches().size());
    }

    @Test
    void replaceChangesOnlyTheGivenFilesAndKeepsHistory() throws IOException {
        save("a.js", "add('minecraft:stick')\nadd('minecraft:stone')");
        save("b.js", "add('minecraft:stick')");
        java.util.regex.Pattern pattern = java.util.regex.Pattern.compile("minecraft:(st\\w+)");
        List<KubeJsFiles.Replaced> done = files.replace(pattern, "mod:$1", List.of("a.js"));
        assertEquals(1, done.size());
        assertEquals(2, done.get(0).count());
        assertEquals("add('mod:stick')\nadd('mod:stone')", files.read("a.js"));
        assertEquals("add('minecraft:stick')", files.read("b.js"));
        assertEquals(List.of("add('minecraft:stick')\nadd('minecraft:stone')"), versionTexts("a.js"));
    }

    @Test
    void aRegularExpressionThatNeverEndsIsStopped() throws IOException {
        files.searchBudgetNanos = 200_000_000L;
        save("server_scripts/a.js", "a".repeat(40));
        // Backtracking tries every way to split the a's into twelve parts before giving up.
        java.util.regex.Pattern evil = java.util.regex.Pattern.compile("(.*a){12}x");
        long start = System.nanoTime();
        assertEquals(400, status(() -> files.search(evil, 100)));
        assertEquals(400, status(() -> files.replace(evil, "x", List.of("server_scripts/a.js"))));
        assertTrue(System.nanoTime() - start < 5_000_000_000L, "took too long");
        // Nothing was written by the replace that ran out of time.
        assertEquals("a".repeat(40), files.read("server_scripts/a.js"));
    }

    @Test
    void aSmallPngThatClaimsAHugePictureIsRefusedBeforeDecoding() throws IOException {
        // A valid PNG header for 100000 x 100000 pixels, without any picture data.
        java.io.ByteArrayOutputStream png = new java.io.ByteArrayOutputStream();
        png.write(new byte[] {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'});
        java.nio.ByteBuffer ihdr = java.nio.ByteBuffer.allocate(17);
        ihdr.put("IHDR".getBytes(StandardCharsets.US_ASCII)).putInt(100_000).putInt(100_000)
                .put((byte) 8).put((byte) 6).put((byte) 0).put((byte) 0).put((byte) 0);
        java.util.zip.CRC32 crc = new java.util.zip.CRC32();
        crc.update(ihdr.array());
        png.write(java.nio.ByteBuffer.allocate(4).putInt(13).array());
        png.write(ihdr.array());
        png.write(java.nio.ByteBuffer.allocate(4).putInt((int) crc.getValue()).array());
        assertEquals(400, status(() -> files.writeAsset("assets/kubejs/textures/item/bomb.png", png.toByteArray())));

        // Another picture format saved under a .png name is not a PNG either.
        java.awt.image.BufferedImage image = new java.awt.image.BufferedImage(16, 16, java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.io.ByteArrayOutputStream bmp = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(image, "bmp", bmp);
        assertEquals(400, status(() -> files.writeAsset("assets/kubejs/textures/item/bmp.png", bmp.toByteArray())));
    }

    @Test
    void createWithContentButNeverOverAFile() throws IOException {
        files.createFile("server_scripts/new.js", "// hi".getBytes(StandardCharsets.UTF_8));
        assertEquals("// hi", files.read("server_scripts/new.js"));
        assertEquals(409, status(() -> files.createFile("server_scripts/new.js", "x".getBytes(StandardCharsets.UTF_8))));
        assertEquals("// hi", files.read("server_scripts/new.js"));
    }
}
