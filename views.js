// Server-rendered HTML pages (no frontend framework, CSS inline in layout).
// Design: indigo/violet brand on soft slate, generous spacing, rounded cards,
// soft shadows, responsive down to small phones.

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const CSS = `
  :root{
    --ink:#0f172a; --body:#334155; --muted:#64748b; --line:#e2e8f0;
    --brand:#4f46e5; --brand2:#7c3aed; --brand-dark:#4338ca;
    --bg:#f8fafc; --card:#ffffff; --ok:#067647; --ok-bg:#ecfdf3;
    --err:#b42318; --err-bg:#fef3f2; --radius:14px;
    --shadow:0 1px 2px rgba(16,24,40,.05),0 8px 24px -12px rgba(16,24,40,.12);
  }
  *{box-sizing:border-box}
  html{scroll-behavior:smooth}
  body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
       margin:0;color:var(--body);background:var(--bg);line-height:1.6;font-size:16px;
       -webkit-font-smoothing:antialiased}
  a{color:var(--brand);text-decoration:none}
  a:hover{text-decoration:underline}
  h1,h2,h3{color:var(--ink);line-height:1.2;margin:0 0 .5em}
  .wrap{max-width:1080px;margin:0 auto;padding:0 1.25rem}

  /* header */
  header.top{position:sticky;top:0;z-index:10;background:rgba(255,255,255,.88);
    backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
  header.top .wrap{display:flex;justify-content:space-between;align-items:center;
    padding-top:.8rem;padding-bottom:.8rem;gap:1rem;flex-wrap:wrap}
  .logo{display:flex;align-items:center;gap:.55rem;font-weight:800;font-size:1.2rem;
    color:var(--ink);letter-spacing:-.01em}
  .logo:hover{text-decoration:none}
  .logo .mark{width:30px;height:30px;border-radius:9px;flex:none;
    background:linear-gradient(135deg,var(--brand),var(--brand2));
    color:#fff;display:flex;align-items:center;justify-content:center;
    font-size:1rem;font-weight:800;box-shadow:var(--shadow)}
  nav{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap}
  nav a{color:var(--body);font-weight:600;padding:.45rem .8rem;border-radius:9px}
  nav a:hover{background:#eef2ff;text-decoration:none;color:var(--brand-dark)}
  nav .who{color:var(--muted);font-size:.9rem;margin-right:.2rem}

  /* buttons */
  .btn{display:inline-flex;align-items:center;gap:.45rem;background:var(--brand);
    color:#fff;border:0;padding:.72rem 1.35rem;border-radius:10px;font:inherit;
    font-weight:650;cursor:pointer;text-decoration:none;box-shadow:var(--shadow);
    transition:background .15s ease,transform .05s ease}
  .btn:hover{background:var(--brand-dark);text-decoration:none}
  .btn:active{transform:translateY(1px)}
  .btn.ghost{background:#fff;color:var(--brand-dark);border:1px solid var(--line)}
  .btn.ghost:hover{background:#eef2ff}
  .btn.danger{background:#d92d20}
  .btn.danger:hover{background:#b42318}
  .btn.small{padding:.42rem .85rem;font-size:.9rem;border-radius:8px;margin:0}
  form.inline-btn{display:inline}

  /* layout blocks */
  main .wrap{padding-top:2.2rem;padding-bottom:3.5rem}
  .card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);
    padding:1.6rem;box-shadow:var(--shadow)}
  .muted{color:var(--muted)}
  .small{font-size:.9rem}

  /* hero */
  .hero{text-align:center;padding:3.2rem 0 2.2rem}
  .badge{display:inline-block;background:#eef2ff;color:var(--brand-dark);
    border:1px solid #e0e7ff;font-weight:650;font-size:.85rem;
    padding:.32rem .8rem;border-radius:999px;margin-bottom:1.1rem}
  .hero h1{font-size:clamp(2.1rem,5.2vw,3.4rem);letter-spacing:-.03em;margin-bottom:.6rem}
  .hero h1 .grad{background:linear-gradient(92deg,var(--brand),var(--brand2));
    -webkit-background-clip:text;background-clip:text;color:transparent}
  .hero p{font-size:1.16rem;color:var(--muted);max-width:660px;margin:0 auto 1.6rem}
  .hero .cta{display:flex;gap:.7rem;justify-content:center;flex-wrap:wrap}
  .hero pre{max-width:620px;margin:2rem auto 0;text-align:left}

  /* steps */
  .steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));
    gap:1rem;margin:1rem 0 2.4rem}
  .step{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);
    padding:1.4rem;box-shadow:var(--shadow)}
  .step .num{width:34px;height:34px;border-radius:50%;flex:none;
    background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;
    display:flex;align-items:center;justify-content:center;font-weight:800;margin-bottom:.7rem}
  .step h3{margin-bottom:.35rem}
  .step p{margin:0;color:var(--muted)}

  /* forms */
  form.stack label{display:block;font-weight:600;color:var(--ink);margin:1rem 0 .35rem}
  form.stack label:first-of-type{margin-top:0}
  input[type=text],input[type=email],input[type=password],input[type=tel],textarea{
    width:100%;padding:.68rem .8rem;border:1px solid #cbd5e1;border-radius:10px;
    font:inherit;background:#fff;color:var(--ink);transition:border-color .15s, box-shadow .15s}
  input:focus,textarea:focus{outline:none;border-color:var(--brand);
    box-shadow:0 0 0 3px rgba(79,70,229,.18)}
  .check-row{display:flex;gap:.55rem;align-items:flex-start;margin:1rem 0 .35rem;font-weight:600;color:var(--ink)}
  .check-row input{width:1.1rem;height:1.1rem;margin-top:.25rem;accent-color:var(--brand);flex:none}
  .check-row .hint{font-weight:400}
  .hint{font-size:.86rem;color:var(--muted);margin-top:.3rem}

  /* pricing */
  .pricing{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));
    gap:1rem;margin:1rem 0 2rem}
  .plan{position:relative}
  .plan.featured{border:2px solid var(--brand)}
  .plan .tag{position:absolute;top:-.72rem;right:1.1rem;background:var(--brand);
    color:#fff;font-size:.75rem;font-weight:700;padding:.22rem .6rem;border-radius:999px}
  .price{font-size:2.3rem;font-weight:800;color:var(--ink);letter-spacing:-.02em}
  .price span{font-size:1rem;color:var(--muted);font-weight:600}
  .plan ul{margin:.8rem 0 0;padding-left:1.15rem;color:var(--muted)}
  .plan li{margin:.3rem 0}

  /* tables */
  .table-scroll{overflow-x:auto;border:1px solid var(--line);border-radius:var(--radius);
    background:#fff;box-shadow:var(--shadow)}
  table{width:100%;border-collapse:collapse;min-width:640px}
  th,td{padding:.8rem 1rem;text-align:left;vertical-align:top;font-size:.95rem}
  th{background:#f8fafc;color:var(--ink);font-size:.82rem;text-transform:uppercase;
    letter-spacing:.05em;border-bottom:1px solid var(--line)}
  td{border-bottom:1px solid #eef2f7}
  tr:last-child td{border-bottom:0}
  tbody tr:hover{background:#fbfcfe}

  code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.88em;
    background:#eef2ff;color:var(--brand-dark);padding:.12rem .4rem;border-radius:6px;
    word-break:break-all}
  pre{background:#0f172a;color:#c7f0d8;padding:1.1rem 1.2rem;border-radius:12px;
    overflow-x:auto;font-size:.85rem;line-height:1.55;margin:.6rem 0 1.2rem}
  pre code{background:transparent;color:inherit;padding:0}

  .pill{display:inline-block;font-size:.78rem;font-weight:650;padding:.18rem .6rem;
    border-radius:999px;background:#fffaeb;color:#b54708;border:1px solid #fef0c7;
    white-space:nowrap}
  .pill.sent{background:var(--ok-bg);color:var(--ok);border-color:#d1fadf}
  .pill.failed{background:var(--err-bg);color:var(--err);border-color:#fecdca}
  .pill .ch{font-weight:800;margin-right:.3rem}

  .usage{display:flex;align-items:center;gap:.8rem;flex-wrap:wrap}
  .usage .bar{width:170px;height:9px;border-radius:999px;background:#e2e8f0;overflow:hidden}
  .usage .bar i{display:block;height:100%;background:linear-gradient(92deg,var(--brand),var(--brand2))}
  .plan-badge{text-transform:capitalize}

  .attach{margin:.55rem 0 0;padding:.55rem .7rem;background:#f8fafc;border:1px solid var(--line);
    border-radius:9px;font-size:.9rem}
  .attach div{margin:.15rem 0;overflow-wrap:anywhere}

  .banner{border-radius:12px;padding:.9rem 1.1rem;margin-bottom:1.4rem;font-weight:550}
  .banner.ok{background:var(--ok-bg);border:1px solid #a6f4c5;color:var(--ok)}
  .banner.err{background:var(--err-bg);border:1px solid #fecdca;color:var(--err)}

  .empty{text-align:center;padding:2.6rem 1.5rem;color:var(--muted)}
  .empty .big{font-size:2rem;display:block;margin-bottom:.4rem}
  .empty h3{margin-bottom:.3rem}
  .empty p{margin:0 auto;max-width:420px}

  .sub-card{background:#fff;border:1px solid var(--line);border-radius:var(--radius);
    padding:1.2rem 1.3rem;box-shadow:var(--shadow);margin-bottom:1rem}
  .sub-head{display:flex;justify-content:space-between;align-items:flex-start;
    gap:1rem;flex-wrap:wrap;margin-bottom:.6rem}
  .sub-fields div{margin:.22rem 0;overflow-wrap:anywhere}
  .sub-fields strong{color:var(--ink)}

  .check{width:74px;height:74px;border-radius:50%;margin:0 auto 1rem;
    background:var(--ok-bg);border:2px solid #a6f4c5;color:var(--ok);
    display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:800}

  .page-head{display:flex;justify-content:space-between;align-items:flex-end;
    gap:1rem;flex-wrap:wrap;margin-bottom:1.4rem}
  .page-head h2{font-size:1.7rem;letter-spacing:-.02em;margin-bottom:.2rem}

  footer{border-top:1px solid var(--line);color:var(--muted);background:#fff}
  footer .wrap{padding-top:1.4rem;padding-bottom:1.4rem;display:flex;
    justify-content:space-between;gap:1rem;flex-wrap:wrap;font-size:.92rem}

  /* legal / policy prose */
  .legal{max-width:760px}
  .legal h3{font-size:1.08rem;margin:1.6rem 0 .3rem}
  .legal p{margin:.4rem 0}
  .legal ul{margin:.4rem 0;padding-left:1.25rem}
  .legal li{margin:.25rem 0}

  @media (max-width:640px){
    .hero{padding:2.2rem 0 1.4rem}
    .card{padding:1.2rem}
    main .wrap{padding-top:1.4rem}
    th,td{padding:.65rem .7rem}
  }
`;

function layout({ title, user, body }) {
  const nav = user
    ? `<span class="who">${esc(user.email)}</span>
       <a href="/dashboard">Dashboard</a>
       <form class="inline-btn" method="POST" action="/logout">
         <button class="btn ghost small" type="submit">Log out</button>
       </form>`
    : `<a href="/login">Log in</a>
       <a class="btn small" href="/register">Sign up free</a>`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} · FormLever</title>
  <style>${CSS}</style>
</head>
<body>
  <header class="top"><div class="wrap">
    <a class="logo" href="/"><span class="mark">F</span>FormLever</a>
    <nav>${nav}</nav>
  </div></header>
  <main><div class="wrap">${body}</div></main>
  <footer><div class="wrap">
    <span>FormLever · Form endpoints for any website.</span>
    <span><a href="/pricing">Pricing</a> · <a href="/terms">Terms</a> ·
      <a href="/privacy">Privacy</a> · <a href="/refund">Refund</a></span>
    <span>No backend. No fuss. Just submissions that arrive.</span>
  </div></footer>
</body>
</html>`;
}

// --- Paddle upgrade UI -------------------------------------------------------
// `paddle` is null until checkout is configured via env (see paddle.js), in
// which case it is { clientToken, env, priceMonthly, priceYearly }. When it
// is null the buttons honestly render a "being set up" state; no fake
// checkout is ever shown.

function paddleScript(paddle, user) {
  if (!paddle) return '';
  const cfg = JSON.stringify({
    token: paddle.clientToken,
    env: paddle.env,
    email: user ? user.email : null,
    userId: user ? String(user.id) : null,
  }).replaceAll('<', '\\u003c');
  return `<script src="https://cdn.paddle.com/paddle/paddle.js"></script>
<script>
(function () {
  var cfg = ${cfg};
  if (cfg.env === 'sandbox') Paddle.Environment.set('sandbox');
  Paddle.Initialize({ token: cfg.token });
  document.querySelectorAll('[data-paddle-price]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      // Checkout needs an account to attach the subscription to; anonymous
      // visitors sign up first and upgrade from their dashboard.
      if (!cfg.email || !cfg.userId) { window.location = '/register'; return; }
      Paddle.Checkout.open({
        items: [{ priceId: btn.getAttribute('data-paddle-price'), quantity: 1 }],
        customer: { email: cfg.email },
        customData: { user_id: cfg.userId }
      });
    });
  });
})();
</script>`;
}

function upgradeButtons({ user, paddle }) {
  if (!paddle) {
    return `<div style="margin-top:1.2rem">
      <button class="btn" type="button" disabled style="opacity:.6;cursor:not-allowed">Upgrade to Pro</button>
      <p class="hint" style="margin-top:.5rem">Pro checkout is being set up. Paid plans
        launch shortly; everything on the Free plan works today.</p>
    </div>`;
  }
  const buttons = [];
  if (paddle.priceMonthly) {
    buttons.push(
      `<button class="btn" type="button" data-paddle-price="${esc(paddle.priceMonthly)}">Upgrade to Pro · $10/mo</button>`
    );
  }
  if (paddle.priceYearly) {
    buttons.push(
      `<button class="btn ghost" type="button" data-paddle-price="${esc(paddle.priceYearly)}">Pro Yearly · $96/yr</button>`
    );
  }
  const hint = user
    ? ''
    : `<p class="hint" style="flex-basis:100%;margin:0">Create your free account first; checkout opens right after, or upgrade any time from your dashboard.</p>`;
  return `<div style="margin-top:1.2rem;display:flex;gap:.6rem;flex-wrap:wrap">${buttons.join('')}${hint}</div>`;
}

function landingPage({ demoKey, origin, user = null, paddle = null }) {
  const body = `
  <section class="hero">
    <span class="badge">Free to start · No credit card · 2-minute setup</span>
    <h1>Your form works.<br><span class="grad">We handle the backend.</span></h1>
    <p>Point any HTML form at your FormLever endpoint and every submission lands
       in your inbox and in a clean dashboard. No server to run, no code to maintain.</p>
    <div class="cta">
      <a class="btn" href="/register">Get your free access key</a>
      <a class="btn ghost" href="#demo">Try the live demo</a>
    </div>
    <pre><code>&lt;form action="${esc(origin)}/submit/YOUR_ACCESS_KEY" method="POST"&gt;</code></pre>
  </section>

  <section class="steps">
    <div class="step"><div class="num">1</div><h3>Create a form</h3>
      <p>Sign up and create a form. You get a unique access key and one line to paste.</p></div>
    <div class="step"><div class="num">2</div><h3>Paste one line</h3>
      <p>Set your form's action to your endpoint. That really is the whole integration.</p></div>
    <div class="step"><div class="num">3</div><h3>Receive submissions</h3>
      <p>Every submission is emailed to you and stored in your dashboard, newest first.</p></div>
  </section>

  <section class="card" id="demo">
    <h2>Try it live</h2>
    <p class="muted">This demo form is wired to a real FormLever endpoint. Submit it, then
       log in with the demo account (demo@example.com, see the README) and you will see
       your submission sitting in the dashboard.</p>
    <form class="stack" method="POST" action="/submit/${esc(demoKey)}">
      <label>Your name <input type="text" name="name" required placeholder="Jane Smith"></label>
      <label>Your email <input type="email" name="email" required placeholder="jane@example.com"></label>
      <label>Message <textarea name="message" rows="3" required placeholder="Say hello..."></textarea></label>
      <!-- Honeypot: humans never see or fill this; bots do, and get dropped. -->
      <input type="text" name="_honey" style="display:none" tabindex="-1" autocomplete="off">
      <button class="btn" type="submit" style="margin-top:1.1rem">Send demo submission</button>
    </form>
  </section>

  <h2 style="margin-top:2.6rem">Simple pricing</h2>
  <p class="muted" style="margin-top:-.3rem">Start free. Upgrade only when your forms get busy.</p>
  <section class="pricing">
    <div class="card plan"><h3>Free</h3><div class="price">$0</div>
      <ul><li>250 submissions / month</li><li>Email delivery</li><li>Dashboard included</li></ul>
      <a class="btn ghost" href="/register" style="margin-top:1.2rem">Start free</a></div>
    <div class="card plan featured"><span class="tag">MOST POPULAR</span><h3>Pro</h3>
      <div class="price">$10<span> / month</span></div>
      <p class="muted small" style="margin:.2rem 0 0">or $96 / year</p>
      <ul><li>5,000 submissions / month</li><li>WhatsApp + Telegram delivery</li><li>File uploads</li><li>Autoresponders</li><li>reCAPTCHA &amp; Turnstile</li><li>Webhooks</li><li>Google Sheets</li><li>Team collaboration</li><li>No "Powered by FormLever" badge</li></ul>
      ${upgradeButtons({ user, paddle })}</div>
  </section>
  ${paddleScript(paddle, user)}`;
  return layout({ title: 'Form endpoints for any website', user, body });
}

function authPage({ title, action, error, submitLabel, altText, altHref, altLabel }) {
  const body = `
  <div class="card" style="max-width:440px;margin:2.5rem auto">
    <h2 style="font-size:1.5rem">${esc(title)}</h2>
    ${error ? `<div class="banner err" style="margin-top:1rem">${esc(error)}</div>` : ''}
    <form class="stack" method="POST" action="${esc(action)}">
      <label>Email <input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>
      <label>Password <input type="password" name="password" required minlength="8" autocomplete="current-password" placeholder="At least 8 characters"></label>
      <button class="btn" type="submit" style="margin-top:1.3rem;width:100%;justify-content:center">${esc(submitLabel)}</button>
    </form>
    <p class="muted small" style="text-align:center;margin:1.1rem 0 0">${esc(altText)} <a href="${esc(altHref)}">${esc(altLabel)}</a></p>
  </div>`;
  return layout({ title, user: null, body });
}

function dashboardPage({ user, forms, sharedForms = [], origin, flash, planInfo, paddle = null }) {
  const rows = forms
    .map(
      (f) => `<tr>
        <td><a href="/forms/${f.id}"><strong>${esc(f.name)}</strong></a></td>
        <td>${esc(f.dest_email)}</td>
        <td><code>${esc(f.access_key)}</code></td>
        <td>${f.submission_count}</td>
        <td>
          <form class="inline-btn" method="POST" action="/forms/${f.id}/delete"
                onsubmit="return confirm('Delete this form and all its submissions?')">
            <button class="btn danger small" type="submit">Delete</button>
          </form>
        </td>
      </tr>`
    )
    .join('');
  const sharedRows = sharedForms
    .map(
      (f) => `<tr>
        <td><a href="/forms/${f.id}"><strong>${esc(f.name)}</strong></a>
            <span class="pill" style="margin-left:.4rem">Shared with you</span></td>
        <td>${esc(f.owner_email)}</td>
        <td style="text-transform:capitalize">${esc(f.member_role)}</td>
        <td>${f.submission_count}</td>
      </tr>`
    )
    .join('');
  const usagePct = planInfo ? Math.min(100, Math.round((planInfo.used / planInfo.limit) * 100)) : 0;
  const planCard = planInfo
    ? planInfo.plan === 'pro'
      ? `<div class="card" style="margin-bottom:1.6rem">
           <h3 style="font-size:1.2rem">You are on Pro 🎉</h3>
           <p class="muted" style="margin:0">5,000 submissions a month, WhatsApp + Telegram
             delivery, and no "Powered by FormLever" badge on your thank-you pages.</p>
           ${
             planInfo.subscriptionStatus
               ? `<p class="muted small" style="margin:.6rem 0 0">Paddle subscription status:
                    <strong>${esc(planInfo.subscriptionStatus)}</strong></p>`
               : ''
           }
         </div>`
      : `<div class="card" style="margin-bottom:1.6rem">
           <h3 style="font-size:1.2rem">Need more than 250 submissions a month?</h3>
           <p class="muted" style="margin:0">Pro gives you 5,000 submissions a month, WhatsApp +
             Telegram delivery, and removes the "Powered by FormLever" badge.</p>
           ${upgradeButtons({ user, paddle })}
         </div>`
    : '';
  const body = `
  ${flash ? `<div class="banner ok">${esc(flash)}</div>` : ''}
  <div class="page-head">
    <div><h2>Your forms</h2>
    <p class="muted" style="margin:0">Every endpoint, key and submission in one place.</p></div>
    ${
      planInfo
        ? `<div class="usage">
             <span class="pill sent plan-badge">${esc(planInfo.plan)} plan</span>
             <span class="bar"><i style="width:${usagePct}%"></i></span>
             <span class="muted small">${planInfo.used} / ${planInfo.limit} submissions this month</span>
           </div>`
        : ''
    }
  </div>
  ${planCard}
  ${
    forms.length
      ? `<div class="table-scroll"><table>
           <thead><tr><th>Name</th><th>Destination email</th><th>Access key</th><th>Submissions</th><th></th></tr></thead>
           <tbody>${rows}</tbody></table></div>`
      : `<div class="card empty"><span class="big">✉️</span><h3>No forms yet</h3>
           <p>Create your first form below. It takes about ten seconds, and you will
              get an access key you can paste into any website.</p></div>`
  }
  ${
    sharedForms.length
      ? `<h3 style="font-size:1.25rem;margin:2rem 0 .8rem">Shared with you</h3>
         <div class="table-scroll"><table>
           <thead><tr><th>Name</th><th>Owner</th><th>Your role</th><th>Submissions</th></tr></thead>
           <tbody>${sharedRows}</tbody></table></div>`
      : ''
  }
  <div class="card" style="margin-top:1.6rem">
    <h3 style="font-size:1.2rem">Create a form</h3>
    <form class="stack" method="POST" action="/forms">
      <label>Form name <input type="text" name="name" required placeholder="Contact form"></label>
      <label>Destination email <input type="email" name="dest_email" required placeholder="you@example.com"></label>
      <p class="hint">Submissions to this form will be emailed to this address.</p>
      <button class="btn" type="submit" style="margin-top:1rem">Create form and get my key</button>
    </form>
  </div>
  <p class="muted small" style="margin-top:1.4rem">Endpoint format: <code>${esc(origin)}/submit/&lt;access_key&gt;</code></p>
  ${paddleScript(paddle, user)}`;
  return layout({ title: 'Dashboard', user, body });
}

// The Apps Script users paste into their Google Sheet (Extensions >
// Apps Script), deploy as a Web app with access "Anyone", and whose URL
// they paste into the form's Google Sheets setting. It appends each
// submission payload as a row, growing the header row as new fields appear.
const APPS_SCRIPT_CODE = `function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var payload = JSON.parse(e.postData.contents);
  var fields = payload.data || {};
  var keys = Object.keys(fields);
  var headers = [];
  if (sheet.getLastRow() > 0) {
    headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getValues()[0].filter(String);
  }
  if (headers.length === 0) {
    headers = ['submitted_at'].concat(keys);
    sheet.appendRow(headers);
  } else {
    keys.forEach(function (k) {
      if (headers.indexOf(k) === -1) {
        headers.push(k);
        sheet.getRange(1, headers.length).setValue(k);
      }
    });
  }
  var row = headers.map(function (h) {
    if (h === 'submitted_at') return payload.submitted_at;
    return fields[h] != null ? fields[h] : '';
  });
  sheet.appendRow(row);
  return ContentService.createTextOutput('ok');
}`;

function formPage({ user, form, submissions, origin, flash, settingsFlash, defaultAutoreply,
                    role = 'owner', members = [], webhookLogs = [], ownerPlan = 'free',
                    whsec = null, integrationsFlash = false, teamFlash = null,
                    captcha = null, captchaOff = false }) {
  const isOwner = role === 'owner';
  const canEdit = role === 'owner' || role === 'editor';
  const isPro = ownerPlan === 'pro';
  const endpoint = `${origin}/submit/${form.access_key}`;
  const htmlSnippet = `<form action="${endpoint}" method="POST">
  <input type="text" name="name" required>
  <input type="email" name="email" required>
  <textarea name="message"></textarea>
  <!-- optional: redirect after success -->
  <!-- <input type="hidden" name="_redirect" value="https://yoursite.com/thanks"> -->
  <button type="submit">Send</button>
</form>`;
  const fetchSnippet = `fetch("${endpoint}", {
  method: "POST",
  headers: { "Content-Type": "application/json", "Accept": "application/json" },
  body: JSON.stringify({ name: "Jane", email: "jane@example.com", message: "Hello!" })
}).then(r => r.json()).then(data => console.log(data)); // { success: true }`;
  const captchaSnippet = captcha
    ? captcha.provider === 'turnstile'
      ? `<!-- Cloudflare Turnstile: add both lines inside your <form>, before the submit button -->
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
<div class="cf-turnstile" data-sitekey="${captcha.siteKey}"></div>`
      : `<!-- Google reCAPTCHA: add both lines inside your <form>, before the submit button -->
<script src="https://www.google.com/recaptcha/api.js" async defer></script>
<div class="g-recaptcha" data-sitekey="${captcha.siteKey}"></div>`
    : '';

  const statusPill = (label, status) => {
    if (!status) return '';
    const cls = status.startsWith('sent') ? ' sent' : status.startsWith('failed') ? ' failed' : '';
    return `<span class="pill${cls}"><span class="ch">${esc(label)}</span>${esc(status)}</span>`;
  };
  const humanSize = (bytes) =>
    bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

  const subs = submissions
    .map((s) => {
      const fields = JSON.parse(s.fields_json);
      const fieldRows = Object.entries(fields)
        .map(([k, v]) => `<div><strong>${esc(k)}:</strong> ${esc(v)}</div>`)
        .join('');
      let attachments = [];
      try {
        attachments = JSON.parse(s.attachments_json || '[]');
      } catch {}
      const attachHtml = attachments.length
        ? `<div class="attach">${attachments
            .map(
              (a) =>
                `<div>📎 <a href="/forms/${form.id}/files/${esc(a.stored_name)}">${esc(a.original_name)}</a>
                   <span class="muted">(${humanSize(a.size)})</span></div>`
            )
            .join('')}</div>`
        : '';
      return `<div class="sub-card">
        <div class="sub-head">
          <span class="muted small">${esc(s.created_at.replace('T', ' ').slice(0, 19))} UTC</span>
          <span style="display:flex;gap:.35rem;flex-wrap:wrap">
            ${statusPill('Email', s.delivery_status)}
            ${statusPill('WhatsApp', s.whatsapp_status)}
            ${statusPill('Telegram', s.telegram_status)}
            ${statusPill('Auto-reply', s.autoreply_status)}
          </span>
        </div>
        <div class="sub-fields">${fieldRows || '<div class="muted">No fields</div>'}
          ${s.subject ? `<div class="muted">Subject: ${esc(s.subject)}</div>` : ''}</div>
        ${attachHtml}
        ${isOwner ? `<form class="inline-btn" method="POST" action="/submissions/${s.id}/delete"
              onsubmit="return confirm('Delete this submission?')" style="margin-top:.7rem">
          <button class="btn danger small" type="submit">Delete submission</button>
        </form>` : ''}
      </div>`;
    })
    .join('');

  const logRows = webhookLogs.length
    ? `<ul style="margin:.6rem 0 0;padding-left:1.15rem" class="small muted">${webhookLogs
        .map(
          (l) =>
            `<li><strong style="color:var(--ink)">${l.kind === 'sheets' ? 'Google Sheets' : 'Webhook'}</strong>
               · ${esc(l.status)} · ${esc(l.url)} · ${esc(l.created_at.replace('T', ' ').slice(0, 19))} UTC</li>`
        )
        .join('')}</ul>`
    : '<p class="hint">No attempts yet. They will appear here after the next submission.</p>';

  const integrationsCard = canEdit
    ? `<div class="card" style="margin-top:1.6rem">
    <h3 style="font-size:1.15rem">Integrations</h3>
    <form class="stack" method="POST" action="/forms/${form.id}/integrations">
      <label>Webhook URL <input type="text" name="webhook_url" value="${esc(form.webhook_url || '')}" placeholder="https://your-server.example.com/formlever-hook" ${isPro ? '' : 'readonly'}></label>
      <p class="hint">Every new submission is POSTed to this URL as JSON, signed with your signing secret
         in the <code>X-FormLever-Signature</code> header (HMAC-SHA256 of the raw body). Pro feature.${isPro ? '' : ' Your entry is saved, and delivery starts once the form owner is on Pro.'}</p>
      ${
        form.webhook_secret
          ? `<p class="hint" style="margin-top:.2rem">Signing secret: <strong style="color:var(--ink)">set</strong>. It was shown once when created; regenerate to get a new one (the old one stops working immediately).</p>`
          : `<p class="hint" style="margin-top:.2rem">Signing secret: not created yet. It is generated the first time you save a webhook URL, and shown to you once.</p>`
      }
      <label>Google Sheets Web App URL <input type="text" name="sheets_url" value="${esc(form.sheets_url || '')}" placeholder="https://script.google.com/macros/s/..." ${isPro ? '' : 'readonly'}></label>
      <p class="hint">Every new submission is also appended as a row in your Google Sheet. Pro feature.${isPro ? '' : ' Your entry is saved, and delivery starts once the form owner is on Pro.'}</p>
      <p class="hint" style="margin-top:.2rem">Set it up in about two minutes:</p>
      <ol class="hint" style="margin:.2rem 0 .4rem;padding-left:1.2rem">
        <li>Create a Google Sheet (or open the one you want submissions in).</li>
        <li>In the sheet, open <strong>Extensions &gt; Apps Script</strong>, delete any code there, and paste the code below.</li>
        <li>Click <strong>Deploy &gt; New deployment</strong>, choose type <strong>Web app</strong>.</li>
        <li>Set "Execute as" to <strong>Me</strong> and "Who has access" to <strong>Anyone</strong>, then Deploy and approve the permission prompt.</li>
        <li>Copy the Web app URL, paste it in the field above, and save.</li>
      </ol>
      <pre><code>${esc(APPS_SCRIPT_CODE)}</code></pre>
      <label>Spam protection (CAPTCHA)
        <select name="captcha_provider" style="width:100%;padding:.68rem .8rem;border:1px solid #cbd5e1;border-radius:10px;font:inherit;background:#fff;color:var(--ink)" ${isPro ? '' : 'disabled'}>
          <option value="" ${!form.captcha_provider ? 'selected' : ''}>None</option>
          <option value="turnstile" ${form.captcha_provider === 'turnstile' ? 'selected' : ''}>Cloudflare Turnstile</option>
          <option value="recaptcha" ${form.captcha_provider === 'recaptcha' ? 'selected' : ''}>Google reCAPTCHA</option>
        </select></label>
      ${isPro ? '' : `<input type="hidden" name="captcha_provider" value="${esc(form.captcha_provider || '')}">`}
      <p class="hint">Use your own keys from the provider (Turnstile: Cloudflare dashboard; reCAPTCHA: Google reCAPTCHA admin). Submissions are verified on our server and rejected when the check fails. Pro feature.${isPro ? '' : ' These settings become editable, and verification starts, once the form owner is on Pro.'}</p>
      <label>Site key <input type="text" name="captcha_site_key" value="${esc(form.captcha_site_key || '')}" placeholder="Public key, shown in your page" ${isPro ? '' : 'readonly'}></label>
      <label>Secret key <input type="password" name="captcha_secret_key" value="${esc(form.captcha_secret_key || '')}" placeholder="Private key, used only on the server" autocomplete="off" ${isPro ? '' : 'readonly'}></label>
      ${captchaOff ? '<p class="hint" style="color:var(--err)">A provider is chosen but one or both keys are missing, so CAPTCHA is currently OFF. Save both keys to turn it on.</p>' : ''}
      ${captcha ? `<p class="hint">CAPTCHA is on (${captcha.provider === 'turnstile' ? 'Cloudflare Turnstile' : 'Google reCAPTCHA'}). Add this widget code inside your form, before the submit button:</p><pre><code>${esc(captchaSnippet)}</code></pre>` : ''}
      <button class="btn" type="submit" style="margin-top:1rem">Save integrations</button>
    </form>
    ${form.webhook_secret ? `<form method="POST" action="/forms/${form.id}/webhook/regen" style="margin-top:.8rem" onsubmit="return confirm('Regenerate the signing secret? The old secret stops working immediately.')">
      <button class="btn ghost small" type="submit">Regenerate webhook secret</button>
    </form>` : ''}
    <h3 style="font-size:1.05rem;margin-top:1.6rem">Recent delivery attempts</h3>
    ${logRows}
  </div>`
    : '';

  const memberRows = members.length
    ? `<div class="table-scroll" style="box-shadow:none"><table style="min-width:0">
         <thead><tr><th>Email</th><th>Role</th><th>Status</th>${isOwner ? '<th></th>' : ''}</tr></thead>
         <tbody>${members
           .map(
             (m) => `<tr>
               <td>${esc(m.email)}</td>
               <td style="text-transform:capitalize">${esc(m.role)}</td>
               <td>${m.user_id ? 'Active' : 'Invite pending'}</td>
               ${isOwner ? `<td><form class="inline-btn" method="POST" action="/forms/${form.id}/members/${m.id}/remove" onsubmit="return confirm('Remove this member?')"><button class="btn danger small" type="submit">Remove</button></form></td>` : ''}
             </tr>`
           )
           .join('')}</tbody></table></div>`
    : '<p class="hint">No members yet. Invite someone below and this form will appear in their dashboard.</p>';

  const teamCard = `<div class="card" style="margin-top:1.6rem">
    <h3 style="font-size:1.15rem">Team</h3>
    <p class="hint" style="margin-top:0">People with access to this form. Viewers can read submissions; editors can also change this form's settings. Only the owner can delete the form or manage members.</p>
    ${memberRows}
    ${
      isOwner
        ? `<form class="stack" method="POST" action="/forms/${form.id}/members" style="margin-top:1.2rem">
             <label>Invite by email <input type="email" name="email" required placeholder="teammate@example.com"></label>
             <label>Role
               <select name="role" style="width:100%;padding:.68rem .8rem;border:1px solid #cbd5e1;border-radius:10px;font:inherit;background:#fff;color:var(--ink)">
                 <option value="viewer">Viewer (read submissions)</option>
                 <option value="editor">Editor (read + change settings)</option>
               </select></label>
             <p class="hint">If they already have a FormLever account, the form appears in their dashboard straight away. If not, the invite activates automatically when they sign up with this email.</p>
             <button class="btn" type="submit" style="margin-top:1rem">Send invite</button>
           </form>`
        : ''
    }
  </div>`;

  const body = `
  ${flash ? `<div class="banner ok">${esc(flash)}</div>` : ''}
  ${settingsFlash ? `<div class="banner ok">${esc(settingsFlash)}</div>` : ''}
  ${integrationsFlash ? `<div class="banner ok">Integration settings saved.</div>` : ''}
  ${teamFlash ? `<div class="banner ok">${esc(teamFlash)}</div>` : ''}
  ${whsec ? `<div class="banner ok">Your webhook signing secret is <code>${esc(whsec)}</code><br><span class="small">Save it now: it is shown only this once. Webhook deliveries are signed with it in the X-FormLever-Signature header.</span></div>` : ''}
  <p><a href="/dashboard">&larr; Back to dashboard</a></p>
  <div class="page-head">
    <div><h2>${esc(form.name)}</h2>
    <p class="muted" style="margin:0">Destination: ${esc(form.dest_email)} · Key: <code>${esc(form.access_key)}</code>${isOwner ? '' : ` · Shared with you (${esc(role)})`}</p></div>
  </div>

  ${canEdit ? `<div class="card">
    <h3 style="font-size:1.15rem">Paste this into your website</h3>
    <pre><code>${esc(htmlSnippet)}</code></pre>
    <h3 style="font-size:1.15rem">Or send it with fetch</h3>
    <pre><code>${esc(fetchSnippet)}</code></pre>
    ${captcha ? `<h3 style="font-size:1.15rem">CAPTCHA widget (this form has ${captcha.provider === 'turnstile' ? 'Turnstile' : 'reCAPTCHA'} on)</h3>
    <pre><code>${esc(captchaSnippet)}</code></pre>` : ''}
    <p class="muted small">Special fields: <code>_redirect</code> (URL to send the visitor to after success),
       <code>_subject</code> (email subject line), <code>_honey</code> (hidden honeypot; bots that fill it are silently dropped).</p>
    <p class="muted small" style="margin-bottom:0">File uploads: add <code>enctype="multipart/form-data"</code> to your form and an
       <code>&lt;input type="file"&gt;</code>. Up to 5 files per submission, 10 MB each, are stored and linked under each submission below.</p>
  </div>

  <div class="card" style="margin-top:1.6rem">
    <h3 style="font-size:1.15rem">Delivery settings</h3>
    <form class="stack" method="POST" action="/forms/${form.id}/settings">
      <label>Destination email <input type="email" name="dest_email" required value="${esc(form.dest_email)}"></label>
      <p class="hint">Every submission is emailed to this address.</p>
      <label>WhatsApp number <input type="tel" name="whatsapp_number" value="${esc(form.whatsapp_number || '')}" placeholder="+1 555 123 4567"></label>
      <p class="hint">Also receive each submission as a WhatsApp message (Pro). Leave empty to skip.</p>
      <label>Telegram chat ID <input type="text" name="telegram_chat_id" value="${esc(form.telegram_chat_id || '')}" placeholder="e.g. 123456789"></label>
      <p class="hint">Also receive each submission in Telegram via the FormLever bot (Pro). Leave empty to skip.</p>
      <label class="check-row"><input type="checkbox" name="autoreply_enabled" value="1" ${form.autoreply_enabled ? 'checked' : ''}>
        <span>Auto-reply to the sender <span class="hint" style="display:block">If a submission includes an "email" field, that person automatically gets the message below.</span></span></label>
      <label>Auto-reply message <textarea name="autoreply_message" rows="3">${esc(form.autoreply_message || defaultAutoreply || '')}</textarea></label>
      <button class="btn" type="submit" style="margin-top:1rem">Save settings</button>
    </form>
  </div>

  ${integrationsCard}` : `<div class="card">
    <h3 style="font-size:1.15rem">Shared with you</h3>
    <p class="muted" style="margin:0">You have ${esc(role)} access to this form, so you can read its submissions below. Settings and integrations are managed by the owner${role === 'editor' ? ' and editors' : ''}.</p>
  </div>`}

  ${teamCard}

  <div class="page-head" style="margin:2.2rem 0 1rem">
    <h3 style="font-size:1.3rem;color:var(--ink);margin:0">Submissions (${submissions.length})</h3>
    ${submissions.length ? `<a class="btn ghost small" href="/forms/${form.id}/export.csv">Download CSV</a>` : ''}
  </div>
  ${
    submissions.length
      ? subs
      : `<div class="card empty"><span class="big">📭</span><h3>Nothing here yet</h3>
           <p>Submit your form once using the snippet above and the submission will
              appear here within seconds.</p></div>`
  }`;
  return layout({ title: form.name, user, body });
}

function thankYouPage({ poweredBy = false } = {}) {
  const body = `
  <div class="card" style="max-width:520px;margin:3.5rem auto;text-align:center;padding:2.6rem 2rem">
    <div class="check">✓</div>
    <h2 style="font-size:1.6rem">Thank you</h2>
    <p class="muted" style="margin:0">Your submission was received. We will be in touch soon.</p>
    ${poweredBy ? `<p class="muted small" style="margin:1.4rem 0 0">Powered by <a href="/">FormLever</a></p>` : ''}
  </div>`;
  return layout({ title: 'Thank you', user: null, body });
}

function messagePage({ title, message, user = null }) {
  const body = `<div class="card" style="max-width:520px;margin:3rem auto"><h2>${esc(title)}</h2><p style="margin:0">${esc(message)}</p></div>`;
  return layout({ title, user, body });
}

// --- pricing + legal / policy pages -----------------------------------------
// Public pages linked from the shared footer (Paddle's seller verification
// requires them to exist and be reachable from the website).

function pricingPage({ user = null, paddle = null }) {
  const body = `
  <h2 style="font-size:1.9rem;letter-spacing:-.02em;margin-top:.6rem">Pricing</h2>
  <p class="muted" style="margin-top:-.3rem">Start free. Upgrade only when your forms get busy.
     Prices are in USD and paid plans are billed through Paddle.</p>
  <section class="pricing">
    <div class="card plan"><h3>Free</h3><div class="price">$0</div>
      <ul><li>250 submissions / month</li><li>Email delivery</li><li>Dashboard included</li></ul>
      <a class="btn ghost" href="/register" style="margin-top:1.2rem">Start free</a></div>
    <div class="card plan featured"><span class="tag">MOST POPULAR</span><h3>Pro</h3>
      <div class="price">$10<span> / month</span></div>
      <p class="muted small" style="margin:.2rem 0 0">or $96 / year</p>
      <ul><li>5,000 submissions / month</li><li>WhatsApp + Telegram delivery</li><li>File uploads</li><li>Autoresponders</li><li>reCAPTCHA &amp; Turnstile</li><li>Webhooks</li><li>Google Sheets</li><li>Team collaboration</li><li>No "Powered by FormLever" badge</li></ul>
      ${upgradeButtons({ user, paddle })}</div>
  </section>
  <p class="muted small">Paid plans are billed in advance and renew until cancelled. You can cancel
     at any time; see the <a href="/refund">Refund Policy</a> for how refunds work.</p>
  ${paddleScript(paddle, user)}`;
  return layout({ title: 'Pricing', user, body });
}

// Renders a plain policy page: a heading, an optional intro line, then
// sections of <h3> + paragraphs. Paragraph strings are trusted static
// content written in this file (they may contain links and lists); nothing
// user-supplied ever reaches them.
function legalPage({ title, user = null, intro, sections }) {
  const sectionsHtml = sections
    .map(
      (s) =>
        `<h3>${esc(s.heading)}</h3>${s.paragraphs.map((p) => `<p>${p}</p>`).join('')}`
    )
    .join('');
  const body = `
  <div class="legal">
    <h2 style="font-size:1.9rem;letter-spacing:-.02em;margin-top:.6rem">${esc(title)}</h2>
    ${intro ? `<p class="muted">${esc(intro)}</p>` : ''}
    ${sectionsHtml}
  </div>`;
  return layout({ title, user, body });
}

const CONTACT_EMAIL = 'microsolution747@gmail.com';
const contactLine = `Email us at <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.`;

function termsPage({ user = null } = {}) {
  return legalPage({
    title: 'Terms of Service',
    user,
    intro: 'Effective 30 November 2026',
    sections: [
      {
        heading: 'What FormLever is',
        paragraphs: [
          'FormLever is a form-backend service run by Abdul Sami, a sole trader based in Mirpur, Pakistan. You point an HTML form on your website at a FormLever endpoint; we receive the submissions, store them in your dashboard, and deliver them to you by email and, on the Pro plan, by WhatsApp and Telegram.',
        ],
      },
      {
        heading: 'Your account',
        paragraphs: [
          'You need an account to create forms. Register with a valid email address and keep your password to yourself. You are responsible for everything that happens under your account, including the forms you create and the settings you choose.',
        ],
      },
      {
        heading: 'Acceptable use',
        paragraphs: [
          'Do not use FormLever to send spam, to collect or store illegal content, to run phishing or malware, or to abuse the submission endpoints, for example by flooding them or by submitting data you have no right to collect. We may suspend or close accounts that break these rules.',
        ],
      },
      {
        heading: 'Plans, limits and fair use',
        paragraphs: [
          'The Free plan includes 250 submissions per month and the Pro plan includes 5,000. Limits are counted across all of your forms and reset each calendar month; submissions over the limit are rejected and are not stored. If your usage threatens the service for other customers, we may apply fair-use limits, and we will talk to you first wherever we reasonably can.',
        ],
      },
      {
        heading: 'Paid plans and billing',
        paragraphs: [
          'Pro is billed in advance through Paddle, which acts as the merchant of record for all purchases: Paddle handles your payment, any applicable taxes, and your invoice. Subscriptions renew automatically until cancelled. You can cancel at any time, and Pro stays active until the end of the period you have already paid for. Refunds are covered by our <a href="/refund">Refund Policy</a>.',
        ],
      },
      {
        heading: 'The service, as is',
        paragraphs: [
          'We work hard to keep FormLever available, fast and secure, and we will make reasonable efforts to keep it running. The service is provided "as is" without warranties of any kind. We do not guarantee that it will be uninterrupted or error-free, and deliveries by email, WhatsApp and Telegram depend on third-party networks that are outside our control.',
        ],
      },
      {
        heading: 'Liability',
        paragraphs: [
          'To the fullest extent allowed by law, our total liability for anything arising from your use of FormLever is limited to the amount you paid for the service in the twelve months before the claim. We are not liable for indirect losses, such as lost profits or lost business.',
        ],
      },
      {
        heading: 'Your forms and your visitors',
        paragraphs: [
          'You are responsible for the forms you create and for the data your visitors submit through them, including having a lawful basis to collect it and telling your visitors how it is handled. Our <a href="/privacy">Privacy Policy</a> explains what we do with data on our side.',
        ],
      },
      {
        heading: 'Changes to these terms',
        paragraphs: [
          'We may update these terms from time to time. The current version always lives on this page, and material changes will be announced here or by email. Continuing to use FormLever after a change takes effect means you accept the updated terms.',
        ],
      },
      {
        heading: 'Contact',
        paragraphs: [`Questions about these terms? ${contactLine}`],
      },
    ],
  });
}

function privacyPage({ user = null } = {}) {
  return legalPage({
    title: 'Privacy Policy',
    user,
    intro: 'Effective 30 November 2026',
    sections: [
      {
        heading: 'Who we are',
        paragraphs: [
          `FormLever is run by Abdul Sami, a sole trader based in Mirpur, Pakistan. This policy explains what data the service holds and what we do with it. ${contactLine}`,
        ],
      },
      {
        heading: 'Data we collect',
        paragraphs: [
          `<ul>
             <li><strong>Account data:</strong> your email address and a hashed version of your password. Passwords are never stored in plain text.</li>
             <li><strong>Your forms:</strong> the form names, destination email addresses and delivery settings you configure.</li>
             <li><strong>Submissions:</strong> the contents of submissions sent to your forms, including any uploaded files. We process and store these on behalf of the form owner so they can be viewed in the dashboard and delivered.</li>
             <li><strong>Delivery logs:</strong> a record of whether each delivery (email, WhatsApp, Telegram) was sent or failed, plus billing events we receive from Paddle.</li>
           </ul>`,
        ],
      },
      {
        heading: 'How we use data',
        paragraphs: [
          'We use this data only to operate the service: running your account, delivering your submissions to you by email, WhatsApp and Telegram, enforcing plan limits, and keeping the service secure. We do not sell personal data, and we never use submission contents for advertising.',
        ],
      },
      {
        heading: 'Cookies',
        paragraphs: [
          'FormLever uses only the cookies needed to keep you logged in to your account. There are no advertising or third-party tracking cookies.',
        ],
      },
      {
        heading: 'Service providers',
        paragraphs: [
          'We rely on a small number of providers to run FormLever: the website is hosted on Vercel, our database is hosted on Neon, payments are handled by Paddle as our merchant of record, and email is sent via Resend when configured. WhatsApp deliveries pass through WhatsApp and Telegram deliveries through Telegram. Each provider processes data only as needed to provide its part of the service.',
        ],
      },
      {
        heading: 'If you put a FormLever form on your website',
        paragraphs: [
          'You are responsible for your respondents\u2019 data: for having a lawful basis to collect it, and for your own privacy notice to the people who fill in your forms. We process submissions only on your behalf, as described above.',
        ],
      },
      {
        heading: 'Your choices and deletion',
        paragraphs: [
          `You can ask us to delete your account and the data attached to it, including your forms, submissions and uploaded files, at any time by emailing ${CONTACT_EMAIL}. We will complete deletion requests within a reasonable time, except where we must keep a record for legal or billing reasons.`,
        ],
      },
      {
        heading: 'Changes and contact',
        paragraphs: [
          `We may update this policy from time to time; the current version always lives on this page. Questions about privacy? ${contactLine}`,
        ],
      },
    ],
  });
}

function refundPage({ user = null } = {}) {
  return legalPage({
    title: 'Refund Policy',
    user,
    intro: 'Effective 30 November 2026',
    sections: [
      {
        heading: 'How billing works',
        paragraphs: [
          'FormLever Pro is a subscription billed in advance, monthly or yearly, through Paddle, our merchant of record. Paddle charges your payment method and handles any applicable taxes and your invoice.',
        ],
      },
      {
        heading: 'Cancelling',
        paragraphs: [
          'You can cancel at any time. Your Pro plan stays active until the end of the period you have already paid for, and you will not be charged again after you cancel.',
        ],
      },
      {
        heading: 'Refunds on your first purchase',
        paragraphs: [
          `If Pro is not for you, email us within 14 days of your first purchase and we will refund it in full. ${contactLine}`,
        ],
      },
      {
        heading: 'Refunds on renewals',
        paragraphs: [
          'If a renewal charge goes through and you did not use the service during the new period, email us within 7 days of the renewal and we will refund that renewal.',
        ],
      },
      {
        heading: 'How refunds are paid',
        paragraphs: [
          'All refunds are issued through Paddle back to the original payment method. How long the money takes to arrive depends on your bank or card provider.',
        ],
      },
      {
        heading: 'Contact',
        paragraphs: [`To request a refund or ask about billing, ${contactLine.charAt(0).toLowerCase() + contactLine.slice(1)}`],
      },
    ],
  });
}

module.exports = {
  esc,
  layout,
  landingPage,
  pricingPage,
  termsPage,
  privacyPage,
  refundPage,
  authPage,
  dashboardPage,
  formPage,
  thankYouPage,
  messagePage,
};
