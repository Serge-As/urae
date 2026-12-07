// Independent ES5 classic script: recovery must work even if the ESM graph or modern JS fails to parse.
(function () {
  var started = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  var stages = [];
  var failures = [];
  var stage = 'LOADING';
  var settled = false;
  var timer = null;
  var mountTimer = null;

  function nowMs() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }

  function isEnglish() {
    try { return localStorage.getItem('tontine.locale') === 'en'; } catch (e) { return false; }
  }

  function tx(fr, en) {
    return isEnglish() ? en : fr;
  }

  function readRelease() {
    var meta = document.querySelector('meta[name="eco-release"]');
    var content = meta ? meta.getAttribute('content') : null;
    if (content) return content;
    var matched = (document.title || '').match(/1\.\d+\.\d+(?:\.\d+)?/);
    return matched ? matched[0] : 'unknown';
  }

  function report() {
    var hasIdb = 'indexedDB' in window;
    var hasSw = 'serviceWorker' in navigator;
    var hasSpeech = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    var hasAudio = typeof MediaRecorder !== 'undefined';
    return {
      protocolVersion: 1,
      generatedAt: new Date().toISOString(),
      release: readRelease(),
      stage: stage,
      elapsedMs: Math.round(nowMs() - started),
      online: navigator.onLine,
      capabilities: {
        indexedDB: hasIdb,
        serviceWorker: hasSw,
        speechRecognition: hasSpeech,
        audioRecording: hasAudio
      },
      stages: stages.slice(-25),
      failures: failures.slice(-12),
      privacy: { cookies: false, accounts: false, financialContent: false, storageContents: false }
    };
  }

  function download() {
    if (typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return;
    var blob = new Blob([JSON.stringify(report(), null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'eco-diagnostic-demarrage.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function repairCache() {
    var finish = function () { location.reload(); };
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
        navigator.serviceWorker.getRegistrations().then(function (regs) {
          var tasks = [];
          for (var i = 0; i < regs.length; i++) tasks.push(regs[i].unregister());
          return Promise.all(tasks);
        }).then(finish, finish);
        return;
      }
    } catch (e) {}
    finish();
  }

  function recover() {
    if (settled) return;
    var screen = document.getElementById('sessionRestoreScreen');
    var card = screen ? screen.querySelector('.session-restore-card') : null;
    if (!card) {
      mountTimer = setTimeout(recover, 200);
      return;
    }
    screen.className = (screen.className ? screen.className + ' ' : '') + 'has-recovery';
    var msg = card.querySelector('p');
    if (msg) {
      msg.textContent = tx(
        'Le démarrage prend trop de temps. Vos données et saisies locales sont conservées.',
        'Startup is taking too long. Your local data and entries are preserved.'
      );
    }
    var controls = card.querySelector('.startup-recovery');
    if (!controls) {
      controls = document.createElement('div');
      controls.className = 'startup-recovery';
      var detail = document.createElement('p');
      detail.id = 'startupStage';
      detail.className = 'hint';
      var retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'primary';
      retry.textContent = tx('Réessayer le démarrage', 'Retry startup');
      retry.onclick = function () { location.reload(); };
      var repair = document.createElement('button');
      repair.type = 'button';
      repair.id = 'repairOfflineCacheBtn';
      repair.textContent = tx('Réparer le cache hors ligne (données conservées)', 'Repair offline cache (data preserved)');
      repair.onclick = repairCache;
      var diag = document.createElement('button');
      diag.type = 'button';
      diag.textContent = tx('Télécharger le diagnostic', 'Download diagnostics');
      diag.onclick = download;
      controls.appendChild(detail);
      controls.appendChild(retry);
      controls.appendChild(repair);
      controls.appendChild(diag);
      card.appendChild(controls);
    }
    var label = controls.querySelector('#startupStage');
    if (label) {
      label.textContent = tx('Étape : ', 'Stage: ') + stage;
    }
  }

  window.addEventListener('eco:boot-stage', function (event) {
    var detail = event && event.detail ? event.detail : {};
    stage = String(detail.stage || 'LOADING').replace(/[^A-Z_]/g, '').slice(0, 50);
    stages.push({ stage: stage, ms: Math.round(nowMs() - started) });
    if (stage === 'READY' || stage === 'SIGNED_OUT' || stage === 'AUTHENTICATED' || stage === 'LOCAL_READY') {
      settled = true;
      clearTimeout(timer);
      clearTimeout(mountTimer);
    } else if (stage === 'FAILED') {
      settled = false;
      recover();
    }
  });

  window.addEventListener('error', function (event) {
    var target = event && event.target ? event.target : null;
    var tag = target && target.tagName ? String(target.tagName).toUpperCase() : '';
    var isScript = tag === 'SCRIPT';
    var isStyle = tag === 'LINK';
    var pathname = '';
    try {
      var raw = (target && (target.src || target.href)) || location.href;
      pathname = new URL(raw, location.href).pathname;
    } catch (e) {}
    failures.push({ kind: isScript ? 'SCRIPT' : (isStyle ? 'STYLE' : 'RUNTIME'), path: pathname.slice(0, 150) });
    if (!settled && isScript) recover();
  }, true);

  window.addEventListener('eco:startup-diagnostics', download);
  window.ecoStartupDiagnostics = report;
  timer = setTimeout(recover, 12000);
})();
