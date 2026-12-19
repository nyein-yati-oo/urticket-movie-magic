package com.urticket.email;

import java.util.Map;

/** Sends one email. The real implementation is SmtpOrLogEmailSender; tests swap in a fake. */
public interface EmailSender {

    /**
     * @param inlineImages content-id -> PNG bytes, referenced in the HTML as {@code <img src="cid:...">}
     */
    record OutgoingEmail(String to, String subject, String html, String plainText, Map<String, byte[]> inlineImages) {
    }

    void send(OutgoingEmail email);
}
