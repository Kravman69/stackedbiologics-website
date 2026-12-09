/* Unpaid-order reminder.
   The decision and both email bodies live here. Nothing on the site can send
   this 60 minutes later: orders are posted from the browser, payment happens
   on Venmo or Cash App, and no server stores whether an order was paid.
   A future worker should call reminderDecision(), then send html and text
   once, then set reminderSent.

   A 2026-12-09 search of all 155 commits found no email server in this repo:
   no EmailJS IDs, Apps Script URL, Cloudflare Worker, MailChannels, Resend,
   SendGrid, Brevo, SMTP, or Formspree. FormSubmit will not deliver
   _autoresponse on an AJAX post or when reCAPTCHA is off. Web3Forms sends
   the shop copy only, to the inbox baked into WEB3FORMS_KEY in app.js.
   To mail the customer an hour later, a server that is not in this repo has
   to call reminderDecision(), send html and text once, then set reminderSent.
   Keep that credential off this public file. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.sbOrderReminder = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var REMINDER_AFTER_MS = 60 * 60 * 1000;
  var HERO_URL = "https://www.stackedbiologics.com/assets/crew/scenes/ko-tan-payment-error.png";
  var SUBJECT = "You got KO'd at checkout \uD83E\uDD4A";
  var PREVIEW = "Your order's still in the ring. It just needs payment.";

  function isTestOrder(order) {
    if (!order) return false;
    if (order.test === true || order.status === "test") return true;
    var number = String(order.orderNo || order.orderNumber || "");
    if (/^TEST[-_]/i.test(number)) return true;
    var email = String(order.email || "").trim().toLowerCase();
    if (!email) return false;
    if (/^(test|testing)@/.test(email)) return true;
    if (/\+test@/.test(email)) return true;
    if (/@(example\.com|example\.org|test\.com|mailinator\.com)$/.test(email)) return true;
    return false;
  }

  function paymentState(order) {
    var status = String(order.paymentStatus || order.status || "unpaid").toLowerCase();
    if (order.paid === true || status === "paid" || status === "complete" || status === "completed") return "paid";
    if (order.canceled === true || status === "canceled" || status === "cancelled") return "canceled";
    return "unpaid";
  }

  /* now is milliseconds. submittedAt is milliseconds. */
  function reminderDecision(order, now) {
    var at = typeof now === "number" ? now : Date.now();
    if (!order) return { send: false, reason: "missing" };
    if (isTestOrder(order)) return { send: false, reason: "test" };
    if (order.reminderSent === true) return { send: false, reason: "already_reminded" };
    var pay = paymentState(order);
    if (pay === "paid") return { send: false, reason: "paid" };
    if (pay === "canceled") return { send: false, reason: "canceled" };
    var submitted = order.submittedAt || order.ts || 0;
    if (!submitted || at - submitted < REMINDER_AFTER_MS) return { send: false, reason: "too_soon" };
    if (!order.email) return { send: false, reason: "no_email" };
    return { send: true, reason: "due" };
  }

  function firstName(name) {
    var part = String(name || "").trim().split(/\s+/)[0];
    return part || "there";
  }

  function itemLines(items) {
    return (items || []).map(function (item) {
      var qty = item.qty || 1;
      return (item.name || "Item") + " \u00d7 " + qty;
    });
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildReminder(order) {
    var name = firstName(order.name || order.firstName);
    var number = order.orderNo || order.orderNumber || "";
    var link = order.orderLink || order.order_link || "https://www.stackedbiologics.com/delivery.html";
    var hero = order.heroUrl || HERO_URL;
    var lines = itemLines(order.items);
    var itemText = lines.length ? lines.join("\n") : "(no items recorded)";
    var itemHtml = lines.length
      ? lines.map(function (line) { return "<li style=\"margin:0 0 6px;color:#e8ecf3;\">" + escapeHtml(line) + "</li>"; }).join("")
      : "<li style=\"margin:0;color:#e8ecf3;\">(no items recorded)</li>";

    var text = [
      "ROUND 1 GOES TO... NOBODY YET.",
      "Hey " + name + ",",
      "You built your order, stepped into the ring, and then the bell rang before payment went through. No shame. Happens to the best of us. Even Tan Man hits the mat sometimes.",
      "Your order is still waiting in your corner. Finish payment and we'll get it packed and moving.",
      "[ FINISH MY ORDER ] " + link,
      "Order: #" + number,
      "Items: " + itemText,
      "Hit a snag with payment? Just reply to this email and the crew will sort you out.",
      "Get back up,",
      "The Stacked Biologics Crew",
      "Research use only. Not for human consumption."
    ].join("\n\n");

    var html = [
      "<!DOCTYPE html>",
      "<html lang=\"en\">",
      "<head>",
      "<meta charset=\"utf-8\">",
      "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">",
      "<title>" + escapeHtml(SUBJECT) + "</title>",
      "</head>",
      "<body style=\"margin:0;padding:0;background:#070b12;\">",
      "<div style=\"display:none;max-height:0;overflow:hidden;mso-hide:all;\">" + escapeHtml(PREVIEW) + "</div>",
      "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#070b12;\">",
      "<tr><td align=\"center\" style=\"padding:24px 12px;\">",
      "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:600px;background:#0a1421;border:1px solid #c9a227;border-radius:16px;overflow:hidden;\">",
      "<tr><td style=\"padding:0;\">",
      "<img src=\"" + escapeHtml(hero) + "\" width=\"600\" alt=\"Tan Man on the mat under a K.O. sign\" style=\"display:block;width:100%;max-width:600px;height:auto;border:0;\">",
      "</td></tr>",
      "<tr><td style=\"padding:28px 24px 8px;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.3;letter-spacing:0.04em;color:#e0be4e;text-align:center;\">",
      "ROUND 1 GOES TO... NOBODY YET.",
      "</td></tr>",
      "<tr><td style=\"padding:16px 24px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#e8ecf3;\">",
      "Hey " + escapeHtml(name) + ",",
      "</td></tr>",
      "<tr><td style=\"padding:12px 24px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#e8ecf3;\">",
      "You built your order, stepped into the ring, and then the bell rang before payment went through. No shame. Happens to the best of us. Even Tan Man hits the mat sometimes.",
      "</td></tr>",
      "<tr><td style=\"padding:12px 24px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#e8ecf3;\">",
      "Your order is still waiting in your corner. Finish payment and we'll get it packed and moving.",
      "</td></tr>",
      "<tr><td align=\"center\" style=\"padding:24px;\">",
      "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\"><tr><td style=\"background:#c9a227;border-radius:8px;\">",
      "<a href=\"" + escapeHtml(link) + "\" style=\"display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;letter-spacing:0.06em;color:#0a1421;text-decoration:none;\">FINISH MY ORDER</a>",
      "</td></tr></table>",
      "</td></tr>",
      "<tr><td style=\"padding:0 24px 8px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#e8ecf3;\">",
      "Order: #" + escapeHtml(number),
      "</td></tr>",
      "<tr><td style=\"padding:0 24px 8px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#e8ecf3;\">",
      "Items:",
      "<ul style=\"margin:8px 0 0;padding:0 0 0 18px;\">" + itemHtml + "</ul>",
      "</td></tr>",
      "<tr><td style=\"padding:16px 24px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#e8ecf3;\">",
      "Hit a snag with payment? Just reply to this email and the crew will sort you out.",
      "</td></tr>",
      "<tr><td style=\"padding:18px 24px 8px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#e0be4e;\">",
      "Get back up,<br>The Stacked Biologics Crew",
      "</td></tr>",
      "<tr><td style=\"padding:18px 24px 24px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.4;color:#8b95a8;\">",
      "Research use only. Not for human consumption.",
      "</td></tr>",
      "</table>",
      "</td></tr></table>",
      "</body></html>"
    ].join("");

    return { subject: SUBJECT, preview: PREVIEW, html: html, text: text };
  }

  return {
    REMINDER_AFTER_MS: REMINDER_AFTER_MS,
    HERO_URL: HERO_URL,
    SUBJECT: SUBJECT,
    PREVIEW: PREVIEW,
    isTestOrder: isTestOrder,
    reminderDecision: reminderDecision,
    buildReminder: buildReminder,
    firstName: firstName
  };
});
