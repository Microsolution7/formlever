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
    <span>No backend. No fuss. Just submissions that arrive.</span>
  </div></footer>
</body>
</html>`;
}

function landingPage({ demoKey, origin }) {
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
      <ul><li>5,000 submissions / month</li><li>WhatsApp + Telegram delivery</li><li>File uploads</li><li>Auto-reply</li><li>No "Powered by FormLever" badge</li></ul>
      <a class="btn" href="/register" style="margin-top:1.2rem">Go Pro</a></div>
  </section>`;
  return layout({ title: 'Form endpoints for any website', user: null, body });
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

function dashboardPage({ user, forms, origin, flash, planInfo }) {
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
  const usagePct = planInfo ? Math.min(100, Math.round((planInfo.used / planInfo.limit) * 100)) : 0;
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
  ${
    forms.length
      ? `<div class="table-scroll"><table>
           <thead><tr><th>Name</th><th>Destination email</th><th>Access key</th><th>Submissions</th><th></th></tr></thead>
           <tbody>${rows}</tbody></table></div>`
      : `<div class="card empty"><span class="big">✉️</span><h3>No forms yet</h3>
           <p>Create your first form below. It takes about ten seconds, and you will
              get an access key you can paste into any website.</p></div>`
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
  <p class="muted small" style="margin-top:1.4rem">Endpoint format: <code>${esc(origin)}/submit/&lt;access_key&gt;</code></p>`;
  return layout({ title: 'Dashboard', user, body });
}

function formPage({ user, form, submissions, origin, flash, settingsFlash, defaultAutoreply }) {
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
        <form class="inline-btn" method="POST" action="/submissions/${s.id}/delete"
              onsubmit="return confirm('Delete this submission?')" style="margin-top:.7rem">
          <button class="btn danger small" type="submit">Delete submission</button>
        </form>
      </div>`;
    })
    .join('');

  const body = `
  ${flash ? `<div class="banner ok">${esc(flash)}</div>` : ''}
  ${settingsFlash ? `<div class="banner ok">${esc(settingsFlash)}</div>` : ''}
  <p><a href="/dashboard">&larr; Back to dashboard</a></p>
  <div class="page-head">
    <div><h2>${esc(form.name)}</h2>
    <p class="muted" style="margin:0">Destination: ${esc(form.dest_email)} · Key: <code>${esc(form.access_key)}</code></p></div>
  </div>

  <div class="card">
    <h3 style="font-size:1.15rem">Paste this into your website</h3>
    <pre><code>${esc(htmlSnippet)}</code></pre>
    <h3 style="font-size:1.15rem">Or send it with fetch</h3>
    <pre><code>${esc(fetchSnippet)}</code></pre>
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

module.exports = {
  esc,
  layout,
  landingPage,
  authPage,
  dashboardPage,
  formPage,
  thankYouPage,
  messagePage,
};
