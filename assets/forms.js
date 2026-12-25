(function () {
  function setStatus(el, text, kind, linkHref, linkText) {
    el.textContent = text;
    if (linkHref && linkText) {
      el.appendChild(document.createTextNode(' '));
      var a = document.createElement('a');
      a.href = linkHref;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = linkText;
      a.style.textDecoration = 'underline';
      a.style.fontWeight = '600';
      el.appendChild(a);
    }
    el.className = 'cb-status' + (kind ? ' cb-status-' + kind : '');
  }
  function resetTurnstile(form) {
    try {
      if (window.turnstile) {
        var w = form.querySelector('.cf-turnstile');
        window.turnstile.reset(w || undefined);
      }
    } catch (e) {}
  }
  document.querySelectorAll('form.cb-form').forEach(function (form) {
    var status = form.querySelector('.cb-status');
    var button = form.querySelector('button[type="submit"]');
    var label = button ? button.textContent : '';
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = typeof v === 'string' ? v : ''; });
      var email = (data.email || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        setStatus(status, 'Please enter a valid email address.', 'error');
        return;
      }
      if (form.id === 'contact-form' && !(data.message || '').trim()) {
        setStatus(status, 'Please enter a message.', 'error');
        return;
      }
      if (!data['cf-turnstile-response']) {
        setStatus(status, 'Please wait for the verification check to finish, then try again.', 'error');
        return;
      }
      if (button) { button.disabled = true; button.textContent = 'Sending...'; }
      setStatus(status, '', '');
      try {
        var res = await fetch(form.dataset.endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'accept': 'application/json' },
          body: JSON.stringify(data)
        });
        var out = {};
        try { out = await res.json(); } catch (err) {}
        if (res.ok && out.ok) {
          if (form.id === 'club-form') {
            setStatus(
              status,
              out.message || "You're on the list! Thanks for joining the Code Babies Club.",
              'success',
              '/assets/code-babies-activity-sampler.pdf',
              'Download your free 2-page printable sampler (PDF)'
            );
          } else {
            setStatus(status, out.message || 'Thanks!', 'success');
          }
          if (out.status !== 'already_subscribed' || form.id !== 'contact-form') form.reset();
          resetTurnstile(form);
        } else {
          setStatus(status, out.message || 'Something went wrong. Please try again.', 'error');
          resetTurnstile(form);
        }
      } catch (err) {
        setStatus(status, 'Network error. Please try again.', 'error');
        resetTurnstile(form);
      } finally {
        if (button) { button.disabled = false; button.textContent = label; }
      }
    });
  });
})();
