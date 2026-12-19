package com.urticket.config;

import org.springframework.boot.diagnostics.AbstractFailureAnalyzer;
import org.springframework.boot.diagnostics.FailureAnalysis;

/** Stops the app from starting with missing or publicly known secrets. */
public class UnsafeConfigException extends RuntimeException {

    private final String action;

    public UnsafeConfigException(String problem, String action) {
        super(problem);
        this.action = action;
    }

    /** Prints a short explanation instead of a long stack trace (registered in META-INF/spring.factories). */
    static class Analyzer extends AbstractFailureAnalyzer<UnsafeConfigException> {
        @Override
        protected FailureAnalysis analyze(Throwable rootFailure, UnsafeConfigException cause) {
            return new FailureAnalysis(cause.getMessage(), cause.action
                    + "\n\nOn your own computer, use the \"dev\" profile instead: run `mvn spring-boot:run`, "
                    + "or set SPRING_PROFILES_ACTIVE=dev in your IDE's run settings.", cause);
        }
    }
}
