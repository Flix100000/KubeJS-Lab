package net.bananemdnsa.kjslab.web;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class ScriptProblemsTest {
    @TempDir
    Path kubejs;

    @Test
    void aSyntaxErrorIsPlacedByTheScriptItsTraceNames() throws IOException {
        Files.createDirectories(kubejs.resolve("server_scripts"));
        Files.writeString(kubejs.resolve("server_scripts/broken.js"), "x(\n");
        var found = ScriptProblems.fromTrace(kubejs, List.of(
                "dev.latvian.mods.rhino.EvaluatorException: missing ) after argument list (server_scripts:broken.js#3)"));
        assertEquals("server_scripts/broken.js", found.path());
        assertEquals(3, found.line());
        assertEquals("broken.js#3", found.source());
    }

    @Test
    void aTraceThatNamesNoScriptOrOneOutsideIsIgnored() {
        assertNull(ScriptProblems.fromTrace(kubejs, List.of("java.lang.NullPointerException")));
        assertNull(ScriptProblems.fromTrace(kubejs, List.of("x (server_scripts:../../evil.js#1)")));
        assertNull(ScriptProblems.fromTrace(kubejs, null));
    }
}
