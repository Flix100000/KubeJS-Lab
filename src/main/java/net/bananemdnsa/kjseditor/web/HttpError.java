package net.bananemdnsa.kjseditor.web;

/** Ends a request with the given status. The message goes to the browser, so it names no paths outside kubejs/. */
public class HttpError extends RuntimeException {
    public final int status;

    public HttpError(int status, String message) {
        super(message);
        this.status = status;
    }
}
