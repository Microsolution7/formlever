// CAPTCHA verification for form submissions: Cloudflare Turnstile and
// Google reCAPTCHA, chosen per form. Each form owner brings their OWN keys
// (site key + secret key, stored on the form); there are no global keys.
//
// A form only counts as captcha-enabled when a provider is chosen AND both
// keys are saved. With keys missing the captcha is treated as disabled (the
// form settings page says so), so a half-configured form never locks real
// visitors out.
//
// Verification is a server-side POST to the provider's siteverify endpoint,
// following the same "really send it, record the real result" rule as the
// other channels: a network error or a success:false answer both fail the
// submission. Nothing is ever faked as verified.

const PROVIDERS = {
  turnstile: {
    verifyUrl: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    tokenField: 'cf-turnstile-response',
  },
  recaptcha: {
    verifyUrl: 'https://www.google.com/recaptcha/api/siteverify',
    tokenField: 'g-recaptcha-response',
  },
};

// The effective captcha config for a form, or null when captcha is off
// (no provider chosen, or provider chosen but keys not saved yet).
function captchaConfig(form) {
  const provider = PROVIDERS[form.captcha_provider] ? form.captcha_provider : null;
  if (!provider) return null;
  if (!form.captcha_site_key || !form.captcha_secret_key) return null;
  return {
    provider,
    siteKey: form.captcha_site_key,
    secretKey: form.captcha_secret_key,
    tokenField: PROVIDERS[provider].tokenField,
    verifyUrl: PROVIDERS[provider].verifyUrl,
  };
}

// True when the owner picked a provider but has not saved both keys yet;
// the settings page uses this to show the "captcha is off" note.
function captchaIncomplete(form) {
  return Boolean(PROVIDERS[form.captcha_provider]) && !captchaConfig(form);
}

// Verify the token from a submission's fields. Returns { ok: true } when
// captcha is disabled or the provider confirms the token; otherwise
// { ok: false, error } and the caller rejects the submission with 403.
async function verifyCaptcha({ form, fields }) {
  const cfg = captchaConfig(form);
  if (!cfg) return { ok: true, skipped: true };
  const token = fields[cfg.tokenField];
  if (!token) return { ok: false, error: 'Captcha token missing' };
  try {
    const res = await fetch(cfg.verifyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: cfg.secretKey, response: token }),
      signal: AbortSignal.timeout(5000),
    });
    const data = await res.json().catch(() => ({}));
    if (data && data.success) return { ok: true };
    return { ok: false, error: 'Captcha verification failed' };
  } catch (err) {
    return { ok: false, error: `Captcha check failed: ${err.message}` };
  }
}

module.exports = { captchaConfig, captchaIncomplete, verifyCaptcha, PROVIDERS };
