import { Resend } from "resend";

const notifyEmail = process.env.LEAD_NOTIFY_EMAIL || "concierge@thurstonhans.com";
const fromEmail = process.env.FROM_EMAIL;
const resendApiKey = process.env.RESEND_API_KEY;

export function isLeadNotificationConfigured() {
  return Boolean(resendApiKey && fromEmail && notifyEmail);
}

export function isOutboundEmailConfigured() {
  return Boolean(resendApiKey && fromEmail);
}

function clean(value) {
  return value || "Not provided";
}

function htmlEscape(value) {
  return clean(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function sendLeadNotification(lead) {
  if (!isLeadNotificationConfigured()) {
    return { skipped: true };
  }

  const resend = new Resend(resendApiKey);
  const crmUrl = `${(process.env.PUBLIC_SITE_URL || "https://desk.thurstonhans.com").replace(/\/$/, "")}/desk/leads/${lead.id}`;
  const subject = `New Thurston Hans Lead: ${lead.serviceRequested}`;
  const text = [
    `Name: ${clean(lead.name)}`,
    `Phone: ${clean(lead.phone)}`,
    `Email: ${clean(lead.email)}`,
    `Business name: ${clean(lead.businessName)}`,
    `Customer type: ${clean(lead.customerType)}`,
    `City: ${clean(lead.city)}`,
    `Service requested: ${clean(lead.serviceRequested)}`,
    `Urgency: ${clean(lead.urgency)}`,
    `Preferred contact: ${clean(lead.preferredContact)}`,
    `Source: ${clean(lead.source)}`,
    `Notes: ${clean(lead.notes)}`,
    "",
    "Message:",
    clean(lead.message),
    "",
    `CRM link: ${crmUrl}`
  ].join("\n");

  const html = `
    <h1>New Thurston Hans Lead</h1>
    <p><strong>Service requested:</strong> ${htmlEscape(lead.serviceRequested)}</p>
    <ul>
      <li><strong>Name:</strong> ${htmlEscape(lead.name)}</li>
      <li><strong>Phone:</strong> ${htmlEscape(lead.phone)}</li>
      <li><strong>Email:</strong> ${htmlEscape(lead.email)}</li>
      <li><strong>Business name:</strong> ${htmlEscape(lead.businessName)}</li>
      <li><strong>Customer type:</strong> ${htmlEscape(lead.customerType)}</li>
      <li><strong>City:</strong> ${htmlEscape(lead.city)}</li>
      <li><strong>Urgency:</strong> ${htmlEscape(lead.urgency)}</li>
      <li><strong>Preferred contact:</strong> ${htmlEscape(lead.preferredContact)}</li>
      <li><strong>Source:</strong> ${htmlEscape(lead.source)}</li>
    </ul>
    <p><strong>Message:</strong></p>
    <p>${htmlEscape(lead.message).replaceAll("\n", "<br>")}</p>
    <p><strong>Notes:</strong></p>
    <p>${htmlEscape(lead.notes).replaceAll("\n", "<br>")}</p>
    <p><a href="${crmUrl}">Open lead in Thurston Hans Service Desk</a></p>
  `;

  return resend.emails.send({
    from: fromEmail,
    to: notifyEmail,
    subject,
    text,
    html
  });
}

export async function sendLeadCustomerAcknowledgement(lead) {
  if (!isLeadNotificationConfigured() || !lead.email) {
    return { skipped: true };
  }

  const resend = new Resend(resendApiKey);
  const subject = "Thurston Hans received your request";
  const text = [
    `Hi ${clean(lead.name)},`,
    "",
    "Thanks - your request was received. Thurston Hans will review the issue and follow up as soon as possible.",
    "",
    "If anything changes or the issue becomes urgent, call or text 501-564-4267.",
    "",
    "Thurston Hans",
    "concierge@thurstonhans.com"
  ].join("\n");

  const html = `
    <p>Hi ${htmlEscape(lead.name)},</p>
    <p>Thanks - your request was received. Thurston Hans will review the issue and follow up as soon as possible.</p>
    <p>If anything changes or the issue becomes urgent, call or text <a href="tel:+15015644267">501-564-4267</a>.</p>
    <p>Thurston Hans<br><a href="mailto:concierge@thurstonhans.com">concierge@thurstonhans.com</a></p>
  `;

  return resend.emails.send({
    from: fromEmail,
    to: lead.email,
    subject,
    text,
    html
  });
}

export async function sendRemoteAssistLinkEmail(session, sessionLink) {
  if (!isOutboundEmailConfigured() || !session.email) {
    return { skipped: true };
  }

  const resend = new Resend(resendApiKey);
  const customerName = clean(session.clientName);
  const subject = "Your Thurston Hans Remote Assist Link";
  const text = [
    `Hi ${customerName},`,
    "",
    "Please open this secure Thurston Hans Remote Assist link when you are ready:",
    sessionLink,
    "",
    "Before sharing your screen, please close passwords, banking pages, medical records, private documents, or anything else you do not want visible.",
    "You can stop sharing at any time.",
    "",
    "If you need help, call or text 501-564-4267.",
    "",
    "Thurston Hans",
    "concierge@thurstonhans.com"
  ].join("\n");

  const html = `
    <p>Hi ${htmlEscape(customerName)},</p>
    <p>Please open this secure Thurston Hans Remote Assist link when you are ready:</p>
    <p><a href="${htmlEscape(sessionLink)}">${htmlEscape(sessionLink)}</a></p>
    <p>Before sharing your screen, please close passwords, banking pages, medical records, private documents, or anything else you do not want visible.</p>
    <p>You can stop sharing at any time.</p>
    <p>If you need help, call or text <a href="tel:+15015644267">501-564-4267</a>.</p>
    <p>Thurston Hans<br><a href="mailto:concierge@thurstonhans.com">concierge@thurstonhans.com</a></p>
  `;

  return resend.emails.send({
    from: fromEmail,
    to: session.email,
    subject,
    text,
    html,
    replyTo: "concierge@thurstonhans.com"
  });
}

export async function sendRemoteAssistCloseoutEmail(closeout) {
  if (!isOutboundEmailConfigured() || !closeout.email) {
    return { skipped: true };
  }

  const resend = new Resend(resendApiKey);
  const customerName = clean(closeout.customerName);
  const subject = "Thurston Hans Remote Support Summary";
  const paymentSection = closeout.paymentLink
    ? ["", "Invoice/payment link:", closeout.paymentLink]
    : closeout.invoiceNumber
      ? ["", `Invoice: ${closeout.invoiceNumber}`]
      : [];
  const reviewUrl = closeout.googleReviewUrl || "";
  const reviewSection = closeout.reviewRequested && reviewUrl
    ? ["", "Review request:", "If the service helped, an honest review would help nearby customers find reliable local IT support.", reviewUrl]
    : closeout.reviewRequested
      ? ["", "Review request:", "A review request has been started. Thank you for helping other local customers find reliable IT support."]
    : [];
  const text = [
    `Hi ${customerName},`,
    "",
    "Thank you for choosing Thurston Hans. Here is a summary of your remote support session.",
    "",
    `Issue worked on: ${clean(closeout.issueWorkedOn)}`,
    `Actions taken: ${clean(closeout.actionsTaken)}`,
    `Outcome: ${clean(closeout.outcome)}`,
    `Next steps: ${clean(closeout.recommendedNextSteps)}`,
    `Follow-up needed: ${clean(closeout.followUpNeeded)}`,
    ...paymentSection,
    ...reviewSection,
    "",
    "If you have questions or the issue comes back, call or text 501-564-4267.",
    "",
    "Thurston Hans",
    "concierge@thurstonhans.com"
  ].join("\n");

  const html = `
    <p>Hi ${htmlEscape(customerName)},</p>
    <p>Thank you for choosing Thurston Hans. Here is a summary of your remote support session.</p>
    <ul>
      <li><strong>Issue worked on:</strong> ${htmlEscape(closeout.issueWorkedOn)}</li>
      <li><strong>Actions taken:</strong> ${htmlEscape(closeout.actionsTaken)}</li>
      <li><strong>Outcome:</strong> ${htmlEscape(closeout.outcome)}</li>
      <li><strong>Next steps:</strong> ${htmlEscape(closeout.recommendedNextSteps)}</li>
      <li><strong>Follow-up needed:</strong> ${htmlEscape(closeout.followUpNeeded)}</li>
    </ul>
    ${closeout.paymentLink ? `<p><strong>Invoice/payment link:</strong><br><a href="${htmlEscape(closeout.paymentLink)}">${htmlEscape(closeout.paymentLink)}</a></p>` : ""}
    ${!closeout.paymentLink && closeout.invoiceNumber ? `<p><strong>Invoice:</strong> ${htmlEscape(closeout.invoiceNumber)}</p>` : ""}
    ${closeout.reviewRequested && reviewUrl ? `<p>If the service helped, an honest review would help nearby customers find reliable local IT support.</p><p><a href="${htmlEscape(reviewUrl)}">Leave an honest review</a></p>` : ""}
    ${closeout.reviewRequested && !reviewUrl ? `<p>A review request has been started. Thank you for helping other local customers find reliable IT support.</p>` : ""}
    <p>If you have questions or the issue comes back, call or text <a href="tel:+15015644267">501-564-4267</a>.</p>
    <p>Thurston Hans<br><a href="mailto:concierge@thurstonhans.com">concierge@thurstonhans.com</a></p>
  `;

  return resend.emails.send({
    from: fromEmail,
    to: closeout.email,
    subject,
    text,
    html,
    replyTo: "concierge@thurstonhans.com"
  });
}

export async function sendReviewRequestEmail(reviewRequest) {
  if (!isOutboundEmailConfigured() || !reviewRequest.email) {
    return { skipped: true };
  }

  const resend = new Resend(resendApiKey);
  const customerName = clean(reviewRequest.customerName);
  const reviewUrl = reviewRequest.googleReviewUrl || "";
  const subject = "How was your Thurston Hans service?";
  const linkText = reviewUrl
    ? ["", "You can leave a review here:", reviewUrl]
    : ["", "Please contact concierge@thurstonhans.com if there is anything else we can help with."];
  const text = [
    `Hi ${customerName},`,
    "",
    "Thank you for choosing Thurston Hans.",
    "If the service helped, an honest review would help nearby customers find reliable local IT support.",
    ...linkText,
    "",
    "Thurston Hans",
    "501-564-4267",
    "concierge@thurstonhans.com"
  ].join("\n");

  const html = `
    <p>Hi ${htmlEscape(customerName)},</p>
    <p>Thank you for choosing Thurston Hans.</p>
    <p>If the service helped, an honest review would help nearby customers find reliable local IT support.</p>
    ${reviewUrl ? `<p><a href="${htmlEscape(reviewUrl)}">Leave an honest review</a></p>` : `<p>Please contact <a href="mailto:concierge@thurstonhans.com">concierge@thurstonhans.com</a> if there is anything else we can help with.</p>`}
    <p>Thurston Hans<br><a href="tel:+15015644267">501-564-4267</a><br><a href="mailto:concierge@thurstonhans.com">concierge@thurstonhans.com</a></p>
  `;

  return resend.emails.send({
    from: fromEmail,
    to: reviewRequest.email,
    subject,
    text,
    html,
    replyTo: "concierge@thurstonhans.com"
  });
}
