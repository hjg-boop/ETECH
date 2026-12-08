const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Plain, safe, mobile-friendly transactional email. Every dynamic value is escaped.
const simpleEmail = ({ heading, lines = [], button, footer = "" }) => {
  const text = [heading, "", ...lines, button ? `\n${button.text}: ${button.url}` : "", footer ? `\n${footer}` : ""].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f3f4f6;font-family:Arial,sans-serif">
<div style="max-width:520px;margin:24px auto;background:#fff;border-radius:10px;padding:28px">
<h2 style="margin:0 0 14px;color:#102a56">${esc(heading)}</h2>
${lines.map((l) => `<p style="margin:0 0 12px;line-height:1.55;color:#374151">${esc(l)}</p>`).join("")}
${button ? `<p style="margin:20px 0"><a href="${esc(button.url)}" style="background:#1769e0;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;display:inline-block">${esc(button.text)}</a></p><p style="font-size:12px;color:#6b7280;word-break:break-all">If the button does not work, open: ${esc(button.url)}</p>` : ""}
${footer ? `<p style="margin-top:20px;font-size:12px;color:#6b7280">${esc(footer)}</p>` : ""}
</div></body></html>`;
  return { text, html };
};

module.exports = { simpleEmail, esc };
