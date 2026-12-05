import { createLocalOCRSession } from './local-ocr-session.js';
import { analyzeImageBlob, dHashDistance, listCapturedMedia, saveCapturedMedia, clearCapturedMedia } from './onboarding-media-store.js';

const el = (tag, text, className) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (className) n.className = className;
  return n;
};

async function extractVideoKeyframes(file, maxFrames = 6) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return [];
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  const objectUrl = URL.createObjectURL(file);
  try {
    video.src = objectUrl;
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('VIDEO_LOAD_TIMEOUT')), 8000);
      video.onloadedmetadata = () => { clearTimeout(t); resolve(); };
      video.onerror = () => { clearTimeout(t); reject(new Error('VIDEO_LOAD_ERROR')); };
    });
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const count = Math.min(maxFrames, Math.max(1, Math.ceil(duration / 2)));
    const frames = [];
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1280, video.videoWidth || 640);
    canvas.height = Math.min(960, video.videoHeight || 480);
    const ctx = canvas.getContext('2d');
    for (let i = 0; i < count; i++) {
      const targetTime = count === 1 ? 0 : (duration * i) / (count - 1);
      await new Promise(resolve => {
        const timer = setTimeout(resolve, 1200);
        video.onseeked = () => { clearTimeout(timer); resolve(); };
        try { video.currentTime = targetTime; } catch { clearTimeout(timer); resolve(); }
      });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(b => resolve(b), 'image/jpeg', 0.9));
      if (blob) frames.push({ blob, name: `${file.name}-frame-${i + 1}.jpg`, atSeconds: Math.round(targetTime * 10) / 10 });
    }
    return frames;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function mountRegisterCaptureUI({ container, scopeId = 'default', tx = fr => fr, onExtracted = () => {}, onMediaChanged = () => {} }) {
  container.replaceChildren();
  const root = el('div', undefined, 'register-capture-box stack compact');

  const controls = el('div', undefined, 'actions');
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.multiple = true;
  fileInput.accept = 'image/*,video/*';
  fileInput.setAttribute('capture', 'environment');
  fileInput.hidden = true;
  fileInput.id = 'registerCaptureFileInput';

  const galleryInput = document.createElement('input');
  galleryInput.type = 'file';
  galleryInput.multiple = true;
  galleryInput.accept = 'image/*,video/*';
  galleryInput.hidden = true;
  galleryInput.id = 'registerGalleryFileInput';

  const cameraBtn = el('button', tx('Prendre photo / filmer le cahier', 'Take photo / film register'), 'primary eco-touch-btn');
  cameraBtn.type = 'button';
  cameraBtn.onclick = () => fileInput.click();

  const uploadBtn = el('button', tx('Choisir des captures / images / vidéo', 'Pick screenshots / images / video'), 'secondary eco-touch-btn');
  uploadBtn.type = 'button';
  uploadBtn.onclick = () => galleryInput.click();

  const ocrBtn = el('button', tx('Lire les pages capturées (OCR local)', 'Read captured pages (local OCR)'), 'secondary eco-touch-btn');
  ocrBtn.type = 'button';

  const clearBtn = el('button', tx('Effacer les captures locales', 'Clear local captures'), 'link-btn');
  clearBtn.type = 'button';

  const cropRow = el('div', undefined, 'actions');
  cropRow.innerHTML = `<label>${tx('Recadrage horizontal %', 'Horizontal crop %')}<input id="registerCropW" type="number" min="40" max="100" value="100"></label><label>${tx('Recadrage vertical %', 'Vertical crop %')}<input id="registerCropH" type="number" min="40" max="100" value="100"></label>`;

  const status = el('p', tx('Vos photos/captures restent uniquement sur cet appareil. Vous pourrez compléter ou corriger ensuite à la voix ou au clavier.', 'Your photos/screenshots stay strictly on this device. You can refine or complete them by voice or keyboard afterwards.'), 'hint');
  status.setAttribute('role', 'status');

  const gallery = el('div', undefined, 'register-capture-gallery stack compact');
  controls.append(cameraBtn, uploadBtn, ocrBtn, clearBtn);
  root.append(fileInput, galleryInput, controls, cropRow, status, gallery);
  container.append(root);

  let items = [];

  const renderGallery = () => {
    gallery.replaceChildren();
    if (!items.length) {
      gallery.append(el('p', tx('Aucune page ou capture ajoutée pour l’instant.', 'No page or screenshot added yet.'), 'hint'));
      onMediaChanged(items);
      return;
    }
    for (const item of items) {
      const card = el('article', undefined, 'item');
      const header = el('strong', `${item.name} · ${item.kind === 'video-frame' ? tx('Image vidéo', 'Video frame') : tx('Page', 'Page')}`);
      const badges = el('p',
        (item.blurry ? tx('⚠ Photo floue détectée (nettoyez l’objectif ou reprenez). ', '⚠ Blurry image detected. ') : tx('✓ Netteté correcte. ', '✓ Sharpness OK. ')) +
        (item.duplicateOf ? tx(`Doublon probable de ${item.duplicateOf}.`, `Probable duplicate of ${item.duplicateOf}.`) : tx(`Empreinte ${item.dHash.slice(0, 8)}`, `Hash ${item.dHash.slice(0, 8)}`)),
        item.blurry ? 'truth-notice' : 'hint'
      );
      card.append(header, badges);
      if (item.ocrText) {
        const pre = el('p', item.ocrText.slice(0, 220), 'hint');
        card.append(pre);
      }
      gallery.append(card);
    }
    onMediaChanged(items);
  };

  const ingestFiles = async fileList => {
    const picked = [...(fileList || [])];
    if (!picked.length) return;
    const cropW = Math.max(0.4, Math.min(1, Number(cropRow.querySelector('#registerCropW')?.value || 100) / 100));
    const cropH = Math.max(0.4, Math.min(1, Number(cropRow.querySelector('#registerCropH')?.value || 100) / 100));
    const cropBox = cropW < 0.99 || cropH < 0.99 ? { x: (1 - cropW) / 2, y: (1 - cropH) / 2, w: cropW, h: cropH } : null;

    status.textContent = tx('Analyse qualité locale (netteté + doublons)…', 'Analyzing local quality (blur + duplicates)…');
    let added = 0;
    for (const file of picked) {
      if (file.type.startsWith('video/') || /\.(mp4|webm|mov|3gp)$/i.test(file.name)) {
        const frames = await extractVideoKeyframes(file).catch(() => []);
        for (const frame of frames) {
          const metrics = await analyzeImageBlob(frame.blob, cropBox);
          const dup = items.find(existing => dHashDistance(existing.dHash, metrics.dHash) <= 6);
          const rec = {
            id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            scopeId,
            name: frame.name,
            kind: 'video-frame',
            mimeType: 'image/jpeg',
            blurScore: metrics.blurScore,
            blurry: metrics.blurry,
            dHash: metrics.dHash,
            duplicateOf: dup ? dup.name : null,
            blob: metrics.blob,
            ocrText: ''
          };
          await saveCapturedMedia(rec).catch(() => {});
          items.push(rec);
          added++;
        }
        continue;
      }
      const metrics = await analyzeImageBlob(file, cropBox).catch(() => ({ blurScore: 100, blurry: false, dHash: `${Date.now().toString(16)}`.padStart(16, '0').slice(0, 16), blob: file }));
      const dup = items.find(existing => dHashDistance(existing.dHash, metrics.dHash) <= 6);
      const rec = {
        id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        scopeId,
        name: file.name,
        kind: 'image',
        mimeType: file.type || 'image/jpeg',
        blurScore: metrics.blurScore,
        blurry: metrics.blurry,
        dHash: metrics.dHash,
        duplicateOf: dup ? dup.name : null,
        blob: metrics.blob,
        ocrText: ''
      };
      await saveCapturedMedia(rec).catch(() => {});
      items.push(rec);
      added++;
    }
    status.textContent = tx(`${added} image(s) prête(s) localement. Lancez « Lire les pages capturées » pour pré-remplir le groupe.`, `${added} image(s) ready locally. Click "Read captured pages" to prefill the group.`);
    renderGallery();
  };

  fileInput.addEventListener('change', () => void ingestFiles(fileInput.files));
  galleryInput.addEventListener('change', () => void ingestFiles(galleryInput.files));

  ocrBtn.onclick = async () => {
    const candidates = items.filter(x => !x.duplicateOf);
    if (!candidates.length) {
      status.textContent = tx('Ajoutez d’abord au moins une photo, capture ou vidéo du cahier.', 'Add at least one photo, screenshot or register video first.');
      return;
    }
    ocrBtn.disabled = true;
    let session = null;
    try {
      session = createLocalOCRSession((stepName, pct) => {
        status.textContent = tx(`Lecture OCR locale : ${stepName}${Number.isFinite(pct) ? ` (${Math.round(pct * 100)} %)` : ''}`, `Local OCR: ${stepName}`);
      });
      const collectedTexts = [];
      for (const item of candidates) {
        if (!item.ocrText && item.blob) {
          item.ocrText = await session.recognize(item.blob);
          await saveCapturedMedia(item).catch(() => {});
        }
        if (item.ocrText?.trim()) collectedTexts.push(item.ocrText.trim());
      }
      const joined = collectedTexts.join('\n');
      status.textContent = joined
        ? tx('Lecture locale terminée : vérifiez les lignes extraites ci-dessous ou complétez à la voix.', 'Local OCR finished: review extracted lines below or complete by voice.')
        : tx('Aucun texte lisible détecté par OCR ; vous pouvez compléter les noms et montants à la voix ou par collage.', 'No readable OCR text detected; you can complete names and amounts by voice or paste.');
      renderGallery();
      if (joined) onExtracted({ text: joined, mediaItems: candidates });
    } catch (error) {
      status.textContent = tx('OCR local indisponible hors moteur téléchargé ; complétez par dictée vocale ou saisie directe.', 'Local OCR engine unavailable; complete via voice dictation or manual entry.');
    } finally {
      session?.terminate?.();
      ocrBtn.disabled = false;
    }
  };

  clearBtn.onclick = async () => {
    await clearCapturedMedia(scopeId).catch(() => {});
    items = [];
    fileInput.value = '';
    galleryInput.value = '';
    status.textContent = tx('Captures locales effacées de cet appareil.', 'Local captures cleared from this device.');
    renderGallery();
  };

  void listCapturedMedia(scopeId).then(saved => {
    if (saved.length) items = saved;
    renderGallery();
  }).catch(() => renderGallery());

  return {
    addExternalFiles: files => ingestFiles(files),
    getItems: () => [...items]
  };
}
