package com.urticket.email;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.web.util.HtmlUtils;

import com.urticket.booking.Booking;
import com.urticket.booking.BookingSeat;
import com.urticket.email.EmailSender.OutgoingEmail;

/** Builds the emails. Every value from the database is HTML-escaped. */
public final class EmailTemplates {

    private EmailTemplates() {
    }

    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("EEEE d MMMM yyyy, h:mm a", Locale.ENGLISH);

    private static String ks(BigDecimal n) {
        return NumberFormat.getIntegerInstance(Locale.US).format(n.setScale(0, RoundingMode.HALF_UP)) + " KS";
    }

    private static String esc(String s) {
        return s == null ? "" : HtmlUtils.htmlEscape(s);
    }

    private static String layout(String title, String body) {
        return """
                <!doctype html><html><body style="margin:0;background:#f4f4f7;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
                <table role="presentation" width="100%%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
                <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden">
                <tr><td style="background:#7c3aed;color:#ffffff;padding:20px 28px;font-size:20px;font-weight:bold">UrTicket · %s</td></tr>
                <tr><td style="padding:28px;font-size:15px;line-height:1.5">%s</td></tr>
                <tr><td style="padding:16px 28px;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb">
                You received this because you have an UrTicket account.</td></tr>
                </table></td></tr></table></body></html>
                """.formatted(esc(title), body);
    }

    public static OutgoingEmail bookingConfirmed(Booking b, byte[] qrPng) {
        var s = b.getShowtime();
        String seats = b.getSeats().stream().map(BookingSeat::getSeatLabel).collect(Collectors.joining(", "));
        String food = b.getFood().stream().map(f -> f.getQuantity() + "× " + f.getFoodItem().getName())
                .collect(Collectors.joining(", "));
        String when = WHEN.format(s.getStartsAt());

        StringBuilder rows = new StringBuilder();
        rows.append(row("Movie", esc(s.getMovie().getTitle())));
        rows.append(row("Cinema", esc(s.getTheater().getName() + " · " + s.getTheater().getLocation())));
        rows.append(row("When", esc(when) + " (" + esc(s.getFormat()) + ")"));
        rows.append(row("Seats", esc(seats)));
        if (!food.isEmpty()) rows.append(row("Food", esc(food)));
        if (b.getDiscountTotal().signum() > 0) rows.append(row("Discount", "−" + ks(b.getDiscountTotal())));
        rows.append(row("<b>Total</b>", "<b>" + ks(b.getTotal()) + "</b>"));

        String html = layout("Booking confirmed", """
                <p>Hi %s,</p>
                <p>Your tickets are booked. Show this QR code at the cinema door:</p>
                <p style="text-align:center"><img src="cid:qr" width="220" height="220" alt="QR code for booking %s"></p>
                <p style="text-align:center;font-size:24px;font-weight:bold;letter-spacing:4px;font-family:monospace">%s</p>
                <table role="presentation" cellpadding="6" cellspacing="0" style="width:100%%;border-collapse:collapse">%s</table>
                <p style="color:#6b7280;font-size:13px">You can cancel from your profile until the show starts.</p>
                """.formatted(esc(b.getUser().getUsername()), esc(b.getCode()), esc(b.getCode()), rows));

        String text = """
                Hi %s,

                Your tickets are booked. Booking code: %s

                Movie:  %s
                Cinema: %s · %s
                When:   %s (%s)
                Seats:  %s%s
                Total:  %s

                Show the code or the QR code at the cinema door.
                """.formatted(b.getUser().getUsername(), b.getCode(), s.getMovie().getTitle(),
                s.getTheater().getName(), s.getTheater().getLocation(), when, s.getFormat(), seats,
                food.isEmpty() ? "" : "\nFood:   " + food, ks(b.getTotal()));

        return new OutgoingEmail(b.getUser().getEmail(),
                "Your tickets for " + s.getMovie().getTitle() + " · " + b.getCode(), html, text, Map.of("qr", qrPng));
    }

    public static OutgoingEmail passwordReset(String username, String email, String link, int validMinutes) {
        String html = layout("Reset your password", """
                <p>Hi %s,</p>
                <p>Someone asked to reset the password for your UrTicket account. If it was you, use this button within %d minutes:</p>
                <p style="text-align:center;margin:28px 0">
                  <a href="%s" style="background:#7c3aed;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold">Choose a new password</a>
                </p>
                <p style="font-size:13px;color:#6b7280">Or paste this link into your browser:<br>%s</p>
                <p style="font-size:13px;color:#6b7280">If you didn't ask for this, ignore this email; your password won't change.</p>
                """.formatted(esc(username), validMinutes, esc(link), esc(link)));
        String text = """
                Hi %s,

                Someone asked to reset the password for your UrTicket account.
                If it was you, open this link within %d minutes:

                %s

                If you didn't ask for this, ignore this email; your password won't change.
                """.formatted(username, validMinutes, link);
        return new OutgoingEmail(email, "Reset your UrTicket password", html, text, Map.of());
    }

    private static String row(String label, String value) {
        return "<tr><td style=\"color:#6b7280;border-bottom:1px solid #f3f4f6;width:30%\">" + label
                + "</td><td style=\"border-bottom:1px solid #f3f4f6\">" + value + "</td></tr>";
    }
}
