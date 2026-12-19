package com.urticket.email;

import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

import com.urticket.config.AppProperties;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;

/**
 * Sends through SMTP when SPRING_MAIL_HOST is set (Spring Boot then creates a JavaMailSender).
 * Without it, the "dev" profile writes the email to the log, so everything still works in development.
 * Elsewhere only a warning is logged: the text can hold a password-reset link, which is a secret.
 */
@Component
public class SmtpOrLogEmailSender implements EmailSender {

    private static final Logger log = LoggerFactory.getLogger(SmtpOrLogEmailSender.class);

    private final ObjectProvider<JavaMailSender> mailSender;
    private final String from;
    private final boolean dev;

    public SmtpOrLogEmailSender(ObjectProvider<JavaMailSender> mailSender, AppProperties props, Environment env) {
        this.mailSender = mailSender;
        this.dev = env.acceptsProfiles(Profiles.of("dev"));
        this.from = props.mail() == null ? "UrTicket <no-reply@urticket.local>" : props.mail().from();
    }

    @Override
    public void send(OutgoingEmail email) {
        JavaMailSender smtp = mailSender.getIfAvailable();
        if (smtp == null && !dev) {
            log.warn("Email '{}' was not sent: set SPRING_MAIL_HOST", email.subject());
            return;
        }
        if (smtp == null) {
            log.info("""

                    ===== EMAIL (not sent: set SPRING_MAIL_HOST to send real email) =====
                    To: {}
                    Subject: {}

                    {}
                    =====================================================================""",
                    email.to(), email.subject(), email.plainText());
            return;
        }
        try {
            MimeMessage message = smtp.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(from);
            helper.setTo(email.to());
            helper.setSubject(email.subject());
            helper.setText(email.plainText(), email.html());
            for (Map.Entry<String, byte[]> img : email.inlineImages().entrySet()) {
                helper.addInline(img.getKey(), new ByteArrayResource(img.getValue()), "image/png");
            }
            smtp.send(message);
            log.info("Sent email '{}' to {}", email.subject(), email.to());
        } catch (MessagingException | RuntimeException e) {
            // An email problem must never break a booking or a login.
            log.error("Could not send email '{}' to {}: {}", email.subject(), email.to(), e.getMessage());
        }
    }
}
