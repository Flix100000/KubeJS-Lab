package net.bananemdnsa.kjseditor.web;

import dev.latvian.mods.rhino.CompilerEnvirons;
import dev.latvian.mods.rhino.Context;
import dev.latvian.mods.rhino.ContextFactory;
import dev.latvian.mods.rhino.ErrorReporter;
import dev.latvian.mods.rhino.EvaluatorException;
import dev.latvian.mods.rhino.Parser;
import dev.latvian.mods.rhino.RhinoException;

import java.util.ArrayList;
import java.util.List;

/**
 * Parses a script with KubeJS' own JavaScript engine, Rhino, without running it. Catches what
 * stops a script from loading at all: syntax errors. Names that do not exist, like a browser-only
 * {@code confirm()}, only fail when the script runs and show up after a reload instead.
 */
public final class ScriptCheck {
    private static final ContextFactory FACTORY = new ContextFactory();

    private ScriptCheck() {
    }

    /** One finding. Line and column start at 1; column 0 means unknown. */
    public record Problem(String severity, int line, int column, String message) {
    }

    public static List<Problem> check(String source, String name) {
        List<Problem> problems = new ArrayList<>();
        Context cx = FACTORY.enter();
        CompilerEnvirons env = new CompilerEnvirons();
        env.initFromContext(cx);
        ErrorReporter reporter = new ErrorReporter() {
            @Override
            public void warning(String message, String sourceName, int line, String lineSource, int offset) {
                problems.add(new Problem("warning", line, offset, message));
            }

            @Override
            public void error(Context context, String message, String sourceName, int line, String lineSource, int offset) {
                problems.add(new Problem("error", line, offset, message));
            }

            @Override
            public EvaluatorException runtimeError(Context context, String message, String sourceName, int line,
                                                   String lineSource, int offset) {
                return new EvaluatorException(context, message, sourceName, line, lineSource, offset);
            }
        };
        env.setErrorReporter(reporter);
        try {
            new Parser(cx, env, reporter).parse(source, name, 1);
        } catch (RhinoException e) {
            // The parser gives up after the first error it cannot recover from; that one is
            // usually already reported, so it is only added if it is new.
            Problem problem = new Problem("error", e.lineNumber(), e.columnNumber(), e.details());
            if (problems.stream().noneMatch(p -> p.line() == problem.line() && p.message().equals(problem.message()))) {
                problems.add(problem);
            }
        }
        return problems;
    }
}
