// Sends each member the contract by email through Gmail.
// Needs GMAIL_USER and GMAIL_APP_PASSWORD in .env (a Gmail "app password",
// not your normal password). Without them, emails are printed to the console.

const nodemailer = require("nodemailer");

let transport;
function getTransport() {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) return null;
  transport ??= nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  });
  return transport;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

async function sendContractEmail(member, version, summary, changes) {
  if (!member.email) return;
  const subject = version.n === 1
    ? `Your stokvel contract (v1) is ready to review`
    : `Stokvel contract updated to v${version.n} — please review again`;
  const text = [
    `Hi ${member.name},`,
    "",
    version.n > 1 ? `${version.changedBy} changed the contract:\n${changes.join("\n")}\n` : `${version.changedBy} proposed a stokvel contract.\n`,
    summary,
    "",
    "Reply to the Stokvel Vault bot to Agree or Request a change.",
    "Nothing is created and no money moves until every member agrees to the same version.",
  ].join("\n");
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px">
    <h2 style="color:#008069;margin:0 0 8px">Stokvel contract v${version.n}</h2>
    <p>Hi ${esc(member.name)},</p>
    ${version.n > 1 ? `<p><b>${esc(version.changedBy)}</b> changed the contract:</p><ul>${changes.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : `<p><b>${esc(version.changedBy)}</b> proposed a stokvel contract.</p>`}
    <pre style="background:#f0f2f5;padding:12px;border-radius:8px;white-space:pre-wrap;font-family:inherit">${esc(summary)}</pre>
    <p>Reply to the Stokvel Vault bot to <b>Agree</b> or <b>Request a change</b>. Nothing is created and no money moves until every member agrees to the same version.</p>
  </div>`;

  const t = getTransport();
  if (!t) return console.log(`[email not configured] To ${member.email}: ${subject}`);
  await t.sendMail({ from: `"Stokvel Vault" <${process.env.GMAIL_USER}>`, to: member.email, subject, text, html });
  console.log(`Email sent to ${member.email}: ${subject}`);
}

module.exports = { sendContractEmail };
