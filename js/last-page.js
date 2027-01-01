'use strict';

(() => {
  const clawScreen = document.getElementById('clawScreen');
  if (!clawScreen) return;

  document.body.insertAdjacentHTML('beforeend', `
    <section class="birthday-last-page" id="birthdayLastPage" aria-label="آخر صفحة من المفاجأة" aria-hidden="true" hidden>
      <div class="last-page-stars" aria-hidden="true"><i>✦</i><i>✧</i><i>♡</i><i>✦</i><i>✧</i><i>♡</i><i>✦</i><i>✧</i></div>
      <div class="last-page-inner">
        <div class="last-birthday-message" aria-label="Happy birthday for being so cute, kind, amazing, bright, sweet, my favorite person, Mariiooommma">
          <p class="last-birthday-main">Happy birthday</p>
          <p class="last-birthday-prefix"><span>for being so</span><span class="last-birthday-word-wrap" aria-live="polite"><span class="last-birthday-word" id="lastBirthdayWord">cute</span></span></p>
        </div>
        <form class="last-page-form" id="lastPageForm" method="post" target="lastPageSubmitFrame">
          <textarea id="lastPageMessage" name="message" maxlength="50000" required aria-label="اكتبي رسالتك المجهولة" autocomplete="off" placeholder="│"></textarea>
          <input class="last-form-honeypot" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
          <div class="last-form-footer">
            <span class="last-form-status" id="lastPageFormStatus" role="status"></span>
            <button class="button gold last-send-button" type="submit" aria-label="إرسال الرسالة" title="إرسال الرسالة"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3 10.7 13.3M21 3l-6.6 18-3.7-7.7L3 9.6 21 3Z"></path></svg></button>
          </div>
        </form>
        <p class="last-page-thanks" id="lastPageThanks" hidden>طرششششش🥳</p>
      </div>
      <iframe class="last-page-submit-frame" id="lastPageSubmitFrame" name="lastPageSubmitFrame" title="إرسال الرسالة المجهولة" aria-hidden="true" tabindex="-1"></iframe>
    </section>
  `);

  const page = document.getElementById('birthdayLastPage');
  const form = document.getElementById('lastPageForm');
  const message = document.getElementById('lastPageMessage');
  const status = document.getElementById('lastPageFormStatus');
  const thanks = document.getElementById('lastPageThanks');
  const submitButton = form?.querySelector('button[type="submit"]');
  const wordWrap = document.querySelector('.last-birthday-word-wrap');
  let word = document.getElementById('lastBirthdayWord');
  const words = [
    { text: 'cute' },
    { text: 'kind' },
    { text: 'amazing' },
    { text: 'bright', bright: true },
    { text: 'sweet' },
    { text: 'my favorite person', favorite: true },
    { text: '♡ 🫶🏻 MARIIOOOMMMA 🫶🏻 ♡', personal: true, duration: 4300 }
  ];
  let wordIndex = 0;
  let wordSwapTimer = 0;
  let wordWidthTimer = 0;
  const wordReduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let wordsStarted = false;
  let pendingSubmission = false;
  let submitTimeout = 0;
  message?.addEventListener('input', () => {
    message.placeholder = message.value ? '' : '│';
  });

  window.startLastBirthdayWords = () => {
    if (wordsStarted || !word || !wordWrap) return;
    wordsStarted = true;
    word.classList.add('is-entering');
    window.setTimeout(() => word.classList.remove('is-entering'), 440);
    const scheduleNextWord = () => {
      const duration = words[wordIndex].duration || 2450;
      window.setTimeout(() => {
        const nextIndex = (wordIndex + 1) % words.length;
        const next = words[nextIndex];
        const outgoing = word;
        const startWidth = wordWrap.getBoundingClientRect().width;
        const incoming = document.createElement('span');
        incoming.className = 'last-birthday-word is-entering';
        incoming.setAttribute('aria-live', 'polite');
        incoming.textContent = next.text;
        incoming.classList.toggle('is-bright', Boolean(next.bright));
        incoming.classList.toggle('is-favorite', Boolean(next.favorite));
        incoming.classList.toggle('is-personal', Boolean(next.personal));

        outgoing.classList.remove('is-entering');
        outgoing.classList.add('is-leaving');
        wordWrap.append(incoming);
        wordWrap.classList.toggle('has-personal', Boolean(next.personal));
        window.clearTimeout(wordWidthTimer);
        if (!wordReduceMotion && startWidth > 0) {
          const wrapStyle = window.getComputedStyle(wordWrap);
          const targetWidth = incoming.getBoundingClientRect().width + (parseFloat(wrapStyle.paddingLeft) || 0) + (parseFloat(wrapStyle.paddingRight) || 0);
          wordWrap.style.transition = 'none';
          wordWrap.style.width = startWidth + 'px';
          void wordWrap.offsetWidth;
          wordWrap.style.transition = 'width .52s cubic-bezier(.22,.75,.25,1)';
          wordWrap.style.width = targetWidth + 'px';
          wordWidthTimer = window.setTimeout(() => {
            wordWrap.style.transition = 'none';
            wordWrap.style.width = '';
          }, 640);
        }
        window.clearTimeout(wordSwapTimer);
        wordSwapTimer = window.setTimeout(() => {
          outgoing.remove();
          incoming.classList.remove('is-entering');
          word = incoming;
          wordIndex = nextIndex;
          scheduleNextWord();
        }, 440);
      }, duration);
    };
    scheduleNextWord();
  };

  const submitFrame = document.getElementById('lastPageSubmitFrame');
  let loadTimer = 0;
  function endPending() {
    pendingSubmission = false;
    window.clearTimeout(submitTimeout);
    window.clearTimeout(loadTimer);
    submitButton.disabled = false;
  }
  function finishSend() {
    endPending();
    message.value = '';
    form.reset();
    message.placeholder = '│';
    status.textContent = '';
    form.hidden = true;
    thanks.hidden = false;
    window.dispatchEvent(new CustomEvent('birthday:last-message-sent'));
    window.setTimeout(() => { thanks.hidden = true; form.hidden = false; }, 4000);
  }
  // Fallback when no reply arrives: the receiver page loading means the message was delivered.
  submitFrame?.addEventListener('load', () => {
    if (!pendingSubmission || !navigator.onLine) return;
    loadTimer = window.setTimeout(() => { if (pendingSubmission) finishSend(); }, 2500);
  });
  window.addEventListener('message', event => {
    if (!pendingSubmission) return; // Apps Script replies from a nested frame, so only the origin is checked
    let host = '';
    try { host = new URL(event.origin).hostname; } catch (_) { return; }
    const trustedOrigin = host === 'script.google.com'
      || host === 'script.googleusercontent.com'
      || host.endsWith('.script.googleusercontent.com');
    if (!trustedOrigin || event.data?.channel !== 'birthday-message-form') return;

    if (event.data.result === 'ok') { finishSend(); return; }
    endPending();
    status.textContent = event.data.result === 'invalid'
      ? 'الرسالة مش كاملة؛ جربي تاني.'
      : 'الإرسال ما تمش. سيبي الرسالة مكانها وجربي تاني.';
  });

  form?.addEventListener('submit', event => {
    event.preventDefault();
    if (!message?.value.trim()) return;
    const endpoint = document.querySelector('meta[name="birthday-sheet-endpoint"]')?.content.trim();
    if (!endpoint) {
      status.textContent = 'ربط الشيت محتاج تفعيل Apps Script مرة واحدة؛ رسالتك لسه ما اتبعتتش.';
      status.classList.add('is-unconfigured');
      return;
    }

    form.action = endpoint;
    form.method = 'post';
    form.target = 'lastPageSubmitFrame';
    pendingSubmission = true;
    status.textContent = 'بنبعت رسالتك…';
    status.classList.remove('is-unconfigured');
    submitButton.disabled = true;
    window.clearTimeout(submitTimeout);
    submitTimeout = window.setTimeout(() => {
      if (!pendingSubmission) return;
      pendingSubmission = false;
      submitButton.disabled = false;
      status.textContent = 'الإرسال ما اتأكدش. سيبي الرسالة مكانها وجربي تاني.';
    }, 18000);
    HTMLFormElement.prototype.submit.call(form);
  });

  window.openBirthdayLastPage = () => {
    if (!page) return;
    page.hidden = false;
    page.setAttribute('aria-hidden', 'false');
    document.body.classList.add('last-page-open');
    window.startLastBirthdayWords?.();
    if (message && !message.value) message.placeholder = '│';
    window.setTimeout(() => message?.focus({ preventScroll: true }), 350);
  };
})();
