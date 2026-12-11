# Wording rules for Ledger Quest (seller master). Removes the Intuit certification (Kevin's Seller Edition decision).
REGEX = [
  (r'<div class="test after" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">\s*<div style="flex:1 1 300px">🧾 <b>Intuit Academy Tax Level 1 Certification</b>[\s\S]*?id="certb">[^<]*</button></div>', ''),
]
RULES = [
  ('const CERT = { URL: "https://academy.intuit.com/programs/tax-level-1",', 'const CERT = { URL: "#",'),
  ('$("#certb").onclick = () => screenCert();', 'if ($("#certb")) $("#certb").onclick = () => screenCert();'),
  ('<b>Iowa standards practiced:</b>', '<b>Standards practiced (Iowa CTE codes):</b>'),
]
BANNED = ["Wheatland", "Calamus", "Kilker", "kkilker", "cal-wheat", "academy.intuit.com/programs"]
