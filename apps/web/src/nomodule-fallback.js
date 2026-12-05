// Pure ES5 fallback shown only to browsers that do not support <script type="module">.
(function () {
  function isEnglish() {
    try { return localStorage.getItem('tontine.locale') === 'en'; } catch (e) { return false; }
  }

  function mountFallbackBanner() {
    if (document.getElementById('ecoNoModuleBanner')) return;
    var screen = document.getElementById('sessionRestoreScreen');
    if (screen && screen.parentNode) {
      screen.hidden = true;
    }
    var auth = document.getElementById('authScreen');
    if (auth) auth.removeAttribute('hidden');

    var banner = document.createElement('div');
    banner.id = 'ecoNoModuleBanner';
    banner.className = 'eco-nomodule-banner';
    banner.setAttribute('role', 'alert');

    var title = document.createElement('strong');
    title.className = 'eco-nomodule-title';
    title.textContent = isEnglish()
      ? 'Browser update recommended to run Eco-System'
      : 'Mise à jour du navigateur nécessaire pour exécuter Eco-System';

    var body = document.createElement('p');
    body.className = 'eco-nomodule-body';
    body.textContent = isEnglish()
      ? 'This device browser does not support standard JavaScript modules. Your local data remains intact; update Chrome or Android System WebView, then reload.'
      : 'Ce navigateur ne prend pas encore en charge les modules JavaScript modernes. Aucune donnée locale n’est perdue : mettez à jour Chrome ou Android System WebView puis actualisez la page.';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'eco-nomodule-btn';
    btn.textContent = isEnglish() ? 'Reload page' : 'Réessayer';
    btn.onclick = function () { location.reload(); };

    banner.appendChild(title);
    banner.appendChild(body);
    banner.appendChild(btn);

    var target = document.body || document.documentElement;
    if (target) target.insertBefore(banner, target.firstChild);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountFallbackBanner);
  } else {
    mountFallbackBanner();
  }
})();
