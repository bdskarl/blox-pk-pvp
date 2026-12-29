// Paddle Domain Approval compliant HTML pages (/pricing, /terms, /privacy, /refund)

const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || 'vanni506@gmail.com';
const SITE_NAME = 'BLOX PK — 3D Penalty Shootout PvP';
const SITE_URL = 'https://blox-pk-pvp.onrender.com';

function layout(title, activePath, bodyHtml) {
  const nav = [
    { href: '/', label: '⚽ Play Game' },
    { href: '/pricing', label: 'Pricing' },
    { href: '/terms', label: 'Terms of Service' },
    { href: '/privacy', label: 'Privacy Policy' },
    { href: '/refund', label: 'Refund Policy' },
  ]
    .map(
      (item) =>
        `<a href="${item.href}" class="nav-link ${activePath === item.href ? 'active' : ''}">${item.label}</a>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} · ${SITE_NAME}</title>
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>⚽</text></svg>" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #091026;
      color: #e2e8f0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      line-height: 1.65;
    }
    header {
      background: rgba(15, 23, 42, 0.95);
      border-bottom: 1px solid rgba(148, 163, 184, 0.2);
      padding: 14px 20px;
      position: sticky;
      top: 0;
      z-index: 10;
    }
    .header-inner {
      max-width: 920px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }
    .brand {
      font-weight: 900;
      font-size: 18px;
      color: #f8fafc;
      text-decoration: none;
    }
    .brand span { color: #38bdf8; }
    nav { display: flex; gap: 10px; flex-wrap: wrap; }
    .nav-link {
      color: #cbd5e1;
      text-decoration: none;
      font-size: 13px;
      font-weight: 700;
      padding: 6px 11px;
      border-radius: 8px;
    }
    .nav-link:hover { background: rgba(56, 189, 248, 0.15); color: #ffffff; }
    .nav-link.active { background: #2563eb; color: #ffffff; }
    main {
      max-width: 920px;
      margin: 28px auto 64px;
      padding: 0 20px;
    }
    .card {
      background: rgba(15, 23, 42, 0.9);
      border: 1.5px solid rgba(148, 163, 184, 0.25);
      border-radius: 16px;
      padding: 28px;
    }
    h1 { margin-top: 0; font-size: 28px; color: #ffffff; }
    h2 { margin-top: 26px; font-size: 18px; color: #38bdf8; }
    p, li { color: #cbd5e1; font-size: 14.5px; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 18px 0;
      font-size: 14px;
    }
    th, td {
      padding: 11px 12px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.2);
      text-align: left;
    }
    th { color: #94a3b8; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
    .price { color: #4ade80; font-weight: 800; }
    .cta {
      display: inline-block;
      margin-top: 14px;
      padding: 12px 22px;
      border-radius: 12px;
      background: linear-gradient(135deg, #7c3aed, #db2777);
      color: #ffffff;
      font-weight: 800;
      text-decoration: none;
    }
    .notice {
      background: rgba(56, 189, 248, 0.1);
      border: 1px solid rgba(56, 189, 248, 0.35);
      padding: 14px 16px;
      border-radius: 12px;
      margin: 18px 0;
      font-size: 13.5px;
    }
    footer {
      max-width: 920px;
      margin: 0 auto 40px;
      padding: 16px 20px;
      border-top: 1px solid rgba(148, 163, 184, 0.18);
      font-size: 12px;
      color: #94a3b8;
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }
  </style>
</head>
<body>
  <header>
    <div class="header-inner">
      <a class="brand" href="/">⚽ BLOX PK <span>PENALTY PvP</span></a>
      <nav>${nav}</nav>
    </div>
  </header>
  <main>
    <div class="card">
      ${bodyHtml}
    </div>
  </main>
  <footer>
    <div>© ${new Date().getFullYear()} BLOX PK. All rights reserved. Contact: <a href="mailto:${SUPPORT_EMAIL}" style="color:#38bdf8">${SUPPORT_EMAIL}</a></div>
    <div>Checkout &amp; tax compliance powered by <strong>Paddle.com</strong> (Merchant of Record).</div>
  </footer>
</body>
</html>`;
}

export function renderPricingPage() {
  return layout(
    'Stadium LED Billboard Pricing',
    '/pricing',
    `
    <h1>3D Stadium LED Billboard Sponsorship Pricing</h1>
    <p><strong>BLOX PK</strong> is a free-to-play 3D multiplayer penalty shootout web game. Indie game developers, creators, and brands can purchase digital LED billboard sponsorship slots positioned directly behind the goal in our 3D stadium.</p>

    <div class="notice">
      <strong>What you receive:</strong> Your custom brand title, tagline, neon color theme (or banner image URL), and clickable sponsor card link displayed inside every live 3D match during your booked campaign window, plus real-time impression and click analytics. All creatives are manually reviewed before going live to ensure family-friendly content.
    </div>

    <h2>Billboard Tier Pricing (One-Time Purchase, USD)</h2>
    <table>
      <thead>
        <tr>
          <th>Placement Tier</th>
          <th>1 Day</th>
          <th>7 Days (20% Off)</th>
          <th>30 Days (35% Off)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Tier 1 — Pitch-Side Outer (#1, #5)</strong><br/><span style="font-size:12px;color:#94a3b8">Classic field-level LED boards</span></td>
          <td class="price">$7</td>
          <td class="price">$39</td>
          <td class="price">$137</td>
        </tr>
        <tr>
          <td><strong>Tier 1 — Pitch-Side Goalpost Prime (#2, #4)</strong><br/><span style="font-size:12px;color:#94a3b8">Directly flanking the goalposts</span></td>
          <td class="price">$12</td>
          <td class="price">$67</td>
          <td class="price">$234</td>
        </tr>
        <tr>
          <td><strong>Tier 2 — Upper Stadium Outer</strong><br/><span style="font-size:12px;color:#94a3b8">Elevated above crossbar, zero obstruction</span></td>
          <td class="price">$10</td>
          <td class="price">$56</td>
          <td class="price">$195</td>
        </tr>
        <tr>
          <td><strong>Tier 2 — Upper Goal Prime (Left / Right)</strong><br/><span style="font-size:12px;color:#94a3b8">Directly above the goal net</span></td>
          <td class="price">$18</td>
          <td class="price">$101</td>
          <td class="price">$351</td>
        </tr>
        <tr>
          <td><strong>Tier 2 — Upper Goal Center VIP</strong><br/><span style="font-size:12px;color:#94a3b8">Dead-center focal point on every penalty kick</span></td>
          <td class="price">$24</td>
          <td class="price">$134</td>
          <td class="price">$468</td>
        </tr>
        <tr>
          <td><strong>Tier 3 — Skyline Giant Left / Right</strong><br/><span style="font-size:12px;color:#94a3b8">Extra-wide top-tier LED mega screens</span></td>
          <td class="price">$16</td>
          <td class="price">$90</td>
          <td class="price">$312</td>
        </tr>
        <tr>
          <td><strong>Tier 3 — Skyline MEGA Center</strong><br/><span style="font-size:12px;color:#94a3b8">Largest center hero billboard in the entire stadium</span></td>
          <td class="price">$29</td>
          <td class="price">$162</td>
          <td class="price">$566</td>
        </tr>
      </tbody>
    </table>

    <p>All prices are one-time campaign fees with no recurring subscription. Applicable sales tax / VAT is calculated automatically at checkout by Paddle.com.</p>
    <a class="cta" href="/">⚽ Open BLOX PK &amp; Book an LED Slot</a>
    `,
  );
}

export function renderTermsPage() {
  return layout(
    'Terms of Service',
    '/terms',
    `
    <h1>Terms of Service</h1>
    <p>Last updated: December 29, 2026</p>
    <p>Welcome to <strong>BLOX PK</strong> (${SITE_URL}). By accessing our web game or purchasing a digital stadium LED billboard sponsorship slot, you agree to these Terms of Service.</p>

    <h2>1. Service Description</h2>
    <p>BLOX PK provides a free browser-based 3D penalty shootout game alongside paid digital billboard sponsorship slots displayed within the 3D stadium environment for fixed campaign durations (1, 7, or 30 days).</p>

    <h2>2. Order Processing &amp; Merchant of Record</h2>
    <div class="notice">
      Our order process is conducted by our online reseller <strong>Paddle.com</strong>. Paddle.com is the Merchant of Record for all our orders. Paddle provides all customer service inquiries and handles returns.
    </div>

    <h2>3. Advertising Content &amp; Moderation</h2>
    <ul>
      <li>All submitted billboard texts, links, and images are subject to manual moderation prior to live display.</li>
      <li>Prohibited content includes adult/NSFW material, illegal gambling, hate speech, malware/phishing links, counterfeit goods, or deceptive claims.</li>
      <li>If a submission is rejected during moderation, a full refund will be issued in accordance with our <a href="/refund" style="color:#38bdf8">Refund Policy</a>.</li>
    </ul>

    <h2>4. Campaign Duration &amp; Availability</h2>
    <p>Approved billboard campaigns run for the exact duration purchased (24 hours per day) starting from approval time. Upon expiration, the slot automatically reverts to house inventory unless renewed.</p>

    <h2>5. Acceptable Gameplay Conduct</h2>
    <p>Players agree not to abuse, exploit, or disrupt multiplayer matchmaking, leaderboards, or chat/taunt systems. We reserve the right to reset abusive nicknames or leaderboard entries.</p>

    <h2>6. Contact</h2>
    <p>For questions about these Terms, contact us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#38bdf8">${SUPPORT_EMAIL}</a>.</p>
    `,
  );
}

export function renderPrivacyPage() {
  return layout(
    'Privacy Policy',
    '/privacy',
    `
    <h1>Privacy Policy</h1>
    <p>Last updated: December 29, 2026</p>
    <p>This Privacy Policy explains how <strong>BLOX PK</strong> (${SITE_URL}) collects and uses information when you play our game or book a stadium LED billboard.</p>

    <h2>1. Information We Collect</h2>
    <ul>
      <li><strong>Gameplay Profile Data:</strong> Chosen display nickname, country flag code, leaderboard motto, ELO rating, win streak, and aggregate kick/dive direction tendencies.</li>
      <li><strong>Sponsor Booking Data:</strong> Brand name, tagline, destination URL, optional banner image URL, and contact email provided when booking an LED billboard slot.</li>
      <li><strong>Aggregate Analytics:</strong> Non-personally-identifiable billboard impression and click counts.</li>
    </ul>

    <h2>2. Payment Processing</h2>
    <p>We do not collect or store credit card numbers or banking details on our servers. All payments are processed securely by <strong>Paddle.com</strong> as our Merchant of Record. Please refer to <a href="https://www.paddle.com/legal/privacy" target="_blank" rel="noreferrer" style="color:#38bdf8">Paddle's Privacy Policy</a> for details on how payment data is handled.</p>

    <h2>3. How We Use Information</h2>
    <ul>
      <li>To operate real-time PvP matchmaking, leaderboards, and opponent tendency displays.</li>
      <li>To review, activate, and report analytics on booked LED billboard sponsorships.</li>
      <li>To respond to customer support or refund requests.</li>
    </ul>

    <h2>4. Data Retention &amp; Deletion Requests</h2>
    <p>You may request removal of your leaderboard profile or sponsor contact email at any time by emailing <a href="mailto:${SUPPORT_EMAIL}" style="color:#38bdf8">${SUPPORT_EMAIL}</a>.</p>
    `,
  );
}

export function renderRefundPage() {
  return layout(
    'Refund Policy',
    '/refund',
    `
    <h1>Refund Policy</h1>
    <p>Last updated: December 29, 2026</p>

    <div class="notice">
      All payments for BLOX PK digital LED billboard sponsorships are processed by <strong>Paddle.com</strong>, our Merchant of Record. Refunds are handled in compliance with Paddle's Buyer Terms and applicable consumer protection laws.
    </div>

    <h2>1. 14-Day Refund Guarantee</h2>
    <p>If you are not satisfied with your digital billboard sponsorship purchase, you may request a full refund within <strong>14 days</strong> of the transaction date by contacting us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#38bdf8">${SUPPORT_EMAIL}</a> or via your Paddle receipt link.</p>

    <h2>2. Automatic Full Refund on Rejected Submissions</h2>
    <p>All billboard creatives undergo moderation before going live. If your submitted creative cannot be approved due to content guidelines and you choose not to submit a revised creative, we will issue a <strong>100% full refund</strong> promptly.</p>

    <h2>3. How to Request a Refund</h2>
    <p>Email <a href="mailto:${SUPPORT_EMAIL}" style="color:#38bdf8">${SUPPORT_EMAIL}</a> with your Paddle order/transaction ID and booking email address. Approved refunds are returned to your original payment method via Paddle within 5–10 business days.</p>
    `,
  );
}
