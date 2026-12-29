/*!
 * New Year greeting card pop-up — temporary, self-expiring.
 * Shows once a day per language, on whichever page is visited first,
 * until 6 Jan 2027 inclusive (Europe/Warsaw); off from
 * 7 Jan 2027 00:00 Warsaw. Closes itself after 10 s.
 * Language: page language, then browser language.
 * No tracking, no cookies; only localStorage day stamps.
 * To remove: delete this file and its <script> tag / injector.
 */
(function () {
  'use strict';
  var START = Date.UTC(2026, 11, 28, 23, 0, 0); // 29 Dec 2026 00:00 Warsaw
  var END = Date.UTC(2027, 0, 6, 23, 0, 0);     // 7 Jan 2027 00:00 Warsaw
  if (Date.now() < START || Date.now() >= END) return;

  var T = {
    pl: ['Szczęśliwego Nowego Roku 2027.',
      'Niech nadchodzący rok przyniesie spokój, zdrowie i dobre decyzje — także te regulacyjne.',
      'Tomasz Krawczyk, Supplemental', 'Zamknij'],
    en: ['Happy New Year 2027.',
      'May the coming year bring you peace, health and good decisions — regulatory ones included.',
      'Tomasz Krawczyk, Supplemental', 'Close'],
    de: ['Frohes neues Jahr 2027.',
      'Möge das kommende Jahr Ruhe, Gesundheit und gute Entscheidungen bringen — auch die regulatorischen.',
      'Tomasz Krawczyk, Supplemental', 'Schließen'],
    fr: ['Bonne année 2027.',
      'Que l’année à venir vous apporte paix, santé et de bonnes décisions — y compris réglementaires.',
      'Tomasz Krawczyk, Supplemental', 'Fermer'],
    cs: ['Šťastný nový rok 2027.',
      'Ať vám nadcházející rok přinese klid, zdraví a dobrá rozhodnutí — i ta regulatorní.',
      'Tomasz Krawczyk, Supplemental', 'Zavřít'],
    sk: ['Šťastný nový rok 2027.',
      'Nech vám nadchádzajúci rok prinesie pokoj, zdravie a dobré rozhodnutia — aj tie regulačné.',
      'Tomasz Krawczyk, Supplemental', 'Zavrieť'],
    ro: ['La mulți ani 2027.',
      'Fie ca anul care vine să vă aducă liniște, sănătate și decizii bune — inclusiv cele de reglementare.',
      'Tomasz Krawczyk, Supplemental', 'Închide'],
    uk: ['Щасливого Нового 2027 року.',
      'Нехай прийдешній рік принесе спокій, здоров’я і добрі рішення — зокрема регуляторні.',
      'Tomasz Krawczyk, Supplemental', 'Закрити'],
    zh: ['2027年新年快乐。',
      '愿新的一年带给您平安、健康与明智的决定——包括法规方面的决定。',
      'Tomasz Krawczyk, Supplemental', '关闭'],
    ja: ['良い2027年をお迎えください。',
      '来る年が平安と健康、そして規制面も含め良い判断をもたらしますように。',
      'Tomasz Krawczyk, Supplemental', '閉じる'],
    hi: ['नव वर्ष 2027 की शुभकामनाएँ।',
      'आने वाला वर्ष आपके लिए शांति, स्वास्थ्य और अच्छे निर्णय लाए — नियामक निर्णय भी।',
      'Tomasz Krawczyk, Supplemental', 'बंद करें'],
    bg: ['Честита Нова 2027 година.',
      'Нека настъпващата година донесе спокойствие, здраве и добри решения — включително регулаторни.',
      'Tomasz Krawczyk, Supplemental', 'Затвори']
  };

  function pickLang() {
    var candidates = [];
    var htmlLang = (document.documentElement.getAttribute('lang') || '').toLowerCase();
    if (htmlLang) candidates.push(htmlLang.split('-')[0]);
    var m = window.location.pathname.match(/^\/(en|de|fr|cs|sk|ro|uk|zh|ja|hi|bg)(\/|$)/);
    if (m) candidates.push(m[1]);
    var nav = (navigator.language || '').toLowerCase();
    if (nav) candidates.push(nav.split('-')[0]);
    for (var i = 0; i < candidates.length; i++) {
      if (T[candidates[i]]) return candidates[i];
    }
    return 'en';
  }
  // Once a day per language, whichever page is visited first (home or a
  // subpage). Switching language shows it again in the new language;
  // further subpages in the same language do not.
  function stampKey(lang) {
    return 'supp-newyear-card-2027-' + lang;
  }

  var open = false;
  var scheduled = null;
  var shown = {}; // in-memory guard when localStorage is unavailable

  function show(lang) {
    var t = T[lang];
    shown[stampKey(lang)] = true;
    try { window.localStorage.setItem(stampKey(lang), new Date().toDateString()); } catch (e) {}
    open = true;
    var css =
      '.sm-ny-overlay{position:fixed;inset:0;z-index:2147483646;background:rgba(8,12,20,.78);display:flex;align-items:center;justify-content:center;padding:16px;opacity:0;transition:opacity .4s}' +
      '.sm-ny-overlay.sm-ny-in{opacity:1}' +
      '.sm-ny-card{position:relative;width:min(92vw,420px);max-height:92vh;overflow:auto;background:#101826;color:#f4ead2;border:1px solid #c9a45c;border-radius:10px;box-shadow:0 18px 60px rgba(0,0,0,.55);font:16px/1.55 Georgia,"Times New Roman",serif;text-align:center}' +
      '.sm-ny-card img{display:block;width:100%;max-height:52vh;object-fit:cover;object-position:top}' +
      '.sm-ny-body{padding:18px 24px 22px}' +
      '.sm-ny-body h2{margin:0 0 10px;font-size:1.25em;line-height:1.35;color:#f4ead2}' +
      '.sm-ny-body p{margin:0 0 12px}' +
      '.sm-ny-sig{font-style:italic;color:#c9a45c!important;margin-bottom:0!important}' +
      '.sm-ny-x{position:absolute;top:8px;right:10px;z-index:2;background:rgba(16,24,38,.92);border:1px solid #c9a45c;border-radius:50%;width:34px;height:34px;color:#f4ead2;font-size:20px;line-height:1;cursor:pointer}' +
      '.sm-ny-x:hover,.sm-ny-x:focus-visible{background:#1a2638;outline:2px solid #c9a45c;outline-offset:2px}';
    var st = document.createElement('style');
    st.appendChild(document.createTextNode(css));
    document.head.appendChild(st);

    var overlay = document.createElement('div');
    overlay.className = 'sm-ny-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', t[0]);

    var card = document.createElement('div');
    card.className = 'sm-ny-card';
    var img = document.createElement('img');
    img.src = '/img/kartka-noworoczna-2027.svg';
    img.alt = '';
    var body = document.createElement('div');
    body.className = 'sm-ny-body';
    var h = document.createElement('h2'); h.textContent = t[0];
    var p = document.createElement('p'); p.textContent = t[1];
    var sig = document.createElement('p'); sig.className = 'sm-ny-sig'; sig.textContent = t[2];
    body.appendChild(h); body.appendChild(p); body.appendChild(sig);
    var x = document.createElement('button');
    x.className = 'sm-ny-x'; x.type = 'button';
    x.setAttribute('aria-label', t[3]); x.textContent = '×';
    card.appendChild(img); card.appendChild(body); card.appendChild(x);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('sm-ny-in'); });
    x.focus();

    var timer = setTimeout(close, 10000);
    function close() {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      open = false;
      scheduled = null;
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    x.addEventListener('click', close);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    document.addEventListener('keydown', onKey);
  }

  function maybeShow() {
    if (open || Date.now() >= END) return;
    var lang = pickLang();
    var key = stampKey(lang);
    if (scheduled === key || shown[key]) return;
    try {
      var today = new Date().toDateString();
      // Legacy keys from the home/subpage version: already seen today counts.
      if (window.localStorage.getItem(key) === today ||
          window.localStorage.getItem(key + '-home') === today ||
          window.localStorage.getItem(key + '-sub') === today) return;
    } catch (e) { /* private mode: still show once per page/language */ }
    scheduled = key;
    setTimeout(function () {
      if (scheduled !== key) return;
      scheduled = null;
      // Language/route may have changed during the wait: re-evaluate then.
      if (stampKey(pickLang()) !== key) { maybeShow(); return; }
      if (!open) show(lang);
    }, 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', maybeShow);
  } else {
    maybeShow();
  }
  // SPA language/route changes without a reload.
  window.addEventListener('popstate', maybeShow);
  window.addEventListener('hashchange', maybeShow);
  if (window.MutationObserver) {
    new MutationObserver(maybeShow).observe(document.documentElement,
      { attributes: true, attributeFilter: ['lang'] });
  }
  var poll = setInterval(function () {
    if (Date.now() >= END) { clearInterval(poll); return; }
    maybeShow();
  }, 1000);
})();
