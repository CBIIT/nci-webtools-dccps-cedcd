import assert from "node:assert/strict";
import test from "node:test";
import { sendMail, sendMail2 } from "../components/mail.js";
import config from "../config/index.js";

const sender = "support@example.org";
const owner = "owner@example.org";

// Exercise Nodemailer's MIME renderer in memory, without the configured SMTP server.
function useTransport(t, transport = { streamTransport: true, buffer: true }) {
  const original = config.mail;
  t.after(() => {
    config.mail = original;
  });
  config.mail = transport;
}

test("questionnaire mail preserves the recipient, subject and plain text", async (t) => {
  useTransport(t);
  const { envelope, message } = await sendMail(sender, owner, "Questionnaire update", "Review the draft.", "");
  assert.equal(envelope.from, sender);
  assert.deepEqual(envelope.to, [owner]);
  const mime = message.toString();
  assert.match(mime, /^Subject: Questionnaire update\r?$/m);
  assert.match(mime, /^Content-Type: text\/plain\b/im);
  assert.match(mime, /\r?\n\r?\nReview the draft\./);
});

test("HTML notifications keep all recipients in a comma-separated list", async (t) => {
  useTransport(t);
  const recipients = [owner, "reviewer@example.org"];
  const html = "<p>Your cohort has been reviewed.</p>";
  const { envelope, message } = await sendMail(sender, recipients.join(", "), "Review completed", "", html);
  assert.deepEqual(envelope.to, recipients);
  const mime = message.toString();
  assert.match(mime, /^Content-Type: text\/html\b/im);
  assert.ok(mime.includes(html));
});

test("cohort reminders keep the support copy and HTML body", async (t) => {
  useTransport(t);
  const { envelope, message } = await sendMail2({
    from: sender,
    to: owner,
    cc: sender,
    subject: "Cohort reminder",
    html: "<p>Review your cohort.</p>",
  });
  assert.deepEqual(envelope.to, [owner, sender]);
  const mime = message.toString();
  assert.match(mime, /^Cc: support@example\.org\r?$/im);
  assert.match(mime, /^Content-Type: text\/html\b/im);
  assert.ok(mime.includes("<p>Review your cohort.</p>"));
});

test("transport failures reject both notification promises", async (t) => {
  const error = new Error("Test transport unavailable");
  useTransport(t, {
    send(_mail, done) {
      done(error);
    },
  });
  await assert.rejects(sendMail(sender, owner, "Test", "", "<p>Test</p>"), error);
  await assert.rejects(sendMail2({ from: sender, to: owner, subject: "Test", html: "<p>Test</p>" }), error);
});
