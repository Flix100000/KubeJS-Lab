package net.bananemdnsa.kjseditor.web;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ScriptCheckTest {
    private static List<ScriptCheck.Problem> errors(String source) {
        return ScriptCheck.check(source, "test.js").stream().filter(p -> p.severity().equals("error")).toList();
    }

    @Test
    void acceptsTypicalKubeJsCode() {
        String script = """
                // priority: 0
                const ores = ['iron', 'gold'];
                let count = 0;
                ServerEvents.recipes(event => {
                  ores.forEach(ore => {
                    event.smelting(`minecraft:${ore}_ingot`, `#c:raw_materials/${ore}`);
                    count++;
                  });
                  event.remove({ output: 'minecraft:stick' });
                });
                confirm('only fails at runtime');
                """;
        assertEquals(List.of(), errors(script));
    }

    @Test
    void reportsSyntaxErrorsWithTheirLine() {
        List<ScriptCheck.Problem> problems = errors("""
                ServerEvents.recipes(event => {
                  event.remove({ output: 'minecraft:stick' }
                });
                """);
        assertFalse(problems.isEmpty());
        assertTrue(problems.get(0).line() >= 2 && problems.get(0).line() <= 3, problems.toString());
        assertFalse(problems.get(0).message().isBlank());
    }

    @Test
    void leavesOutRhinosSummaryOfItsOwnErrors() {
        List<ScriptCheck.Problem> problems = errors("ServerEvents.recipes(event => {\n  event.remove({ output: 'x' \n})\n");
        assertTrue(problems.stream().noneMatch(p -> p.message().startsWith("Compilation produced")), problems.toString());
        assertFalse(problems.isEmpty());
    }

    @Test
    void reportsUnclosedStrings() {
        List<ScriptCheck.Problem> problems = errors("let a = 1;\nlet b = 'oops;\n");
        assertEquals(2, problems.get(0).line(), problems.toString());
    }
}
