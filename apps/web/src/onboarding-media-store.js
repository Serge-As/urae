// Client-only local store and quality checks for captured register images/video frames.
// Media never leaves the device unless explicitly uploaded via an authorized owner.

const DB_NAME = 'eco-onboarding-media-v1';
const STORE_NAME = 'captures';

function openMediaDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('INDEXEDDB_UNAVAILABLE'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('MEDIA_DB_OPEN_FAILED'));
  });
}

export async function saveCapturedMedia(record) {
  const db = await openMediaDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ ...record, savedAt: record.savedAt || new Date().toISOString() });
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error || new Error('MEDIA_SAVE_FAILED'));
    });
  } finally {
    db.close?.();
  }
}

export async function listCapturedMedia(scopeId = 'default') {
  const db = await openMediaDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        resolve(rows.filter(r => !scopeId || r.scopeId === scopeId));
      };
      req.onerror = () => reject(req.error || new Error('MEDIA_LIST_FAILED'));
    });
  } finally {
    db.close?.();
  }
}

export async function clearCapturedMedia(scopeId = 'default') {
  const db = await openMediaDb();
  try {
    const existing = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error || new Error('MEDIA_LIST_FAILED'));
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const item of existing) {
        if (!scopeId || item.scopeId === scopeId) store.delete(item.id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('MEDIA_CLEAR_FAILED'));
    });
  } finally {
    db.close?.();
  }
}

/** Compute Laplacian variance on a grayscale pixel buffer (higher = sharper). */
export function computeBlurScore(grayPixels, width, height) {
  if (!grayPixels || width < 3 || height < 3) return 0;
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const lap =
        grayPixels[i - width] +
        grayPixels[i - 1] +
        grayPixels[i + 1] +
        grayPixels[i + width] -
        4 * grayPixels[i];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }
  if (!count) return 0;
  const mean = sum / count;
  return Math.round((sumSq / count - mean * mean) * 100) / 100;
}

/** Compute 64-bit horizontal difference hash (dHash) over a 9x8 grayscale grid. */
export function computeDHash(gray9x8) {
  if (!gray9x8 || gray9x8.length < 72) return '0'.repeat(16);
  let bits = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const idx = y * 9 + x;
      bits += gray9x8[idx] > gray9x8[idx + 1] ? '1' : '0';
    }
  }
  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

export function dHashDistance(hashA, hashB) {
  if (!hashA || !hashB || hashA.length !== hashB.length) return 64;
  let dist = 0;
  for (let i = 0; i < hashA.length; i++) {
    let x = parseInt(hashA[i], 16) ^ parseInt(hashB[i], 16);
    while (x) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

/** Downsample ImageData/RGBA buffer to grayscale luma or 9x8 grid on device. */
export function rgbaToGrayscale(rgba, width, height) {
  const out = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    out[i] = 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2];
  }
  return out;
}

export function downsampleTo9x8Gray(gray, width, height) {
  const grid = new Float32Array(72);
  for (let y = 0; y < 8; y++) {
    const sy = Math.min(height - 1, Math.floor(((y + 0.5) * height) / 8));
    for (let x = 0; x < 9; x++) {
      const sx = Math.min(width - 1, Math.floor(((x + 0.5) * width) / 9));
      grid[y * 9 + x] = gray[sy * width + sx];
    }
  }
  return grid;
}

/** Extract cropped canvas image from normalized [0..1] box { x, y, w, h }. */
export async function analyzeImageBlob(blob, cropBox = null) {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return { blurScore: 100, blurry: false, dHash: '0'.repeat(16), width: 0, height: 0, blob };
  }
  const bitmap = await createImageBitmap(blob);
  try {
    const sx = cropBox ? Math.max(0, Math.round(cropBox.x * bitmap.width)) : 0;
    const sy = cropBox ? Math.max(0, Math.round(cropBox.y * bitmap.height)) : 0;
    const sw = cropBox ? Math.max(16, Math.min(bitmap.width - sx, Math.round(cropBox.w * bitmap.width))) : bitmap.width;
    const sh = cropBox ? Math.max(16, Math.min(bitmap.height - sy, Math.round(cropBox.h * bitmap.height))) : bitmap.height;

    const sampleW = Math.min(240, sw);
    const sampleH = Math.min(240, sh);
    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sampleW, sampleH);
    const imageData = ctx.getImageData(0, 0, sampleW, sampleH);
    const gray = rgbaToGrayscale(imageData.data, sampleW, sampleH);
    const blurScore = computeBlurScore(gray, sampleW, sampleH);
    const dHash = computeDHash(downsampleTo9x8Gray(gray, sampleW, sampleH));

    let outBlob = blob;
    if (cropBox && canvas.toBlob) {
      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = sw;
      fullCanvas.height = sh;
      fullCanvas.getContext('2d').drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
      outBlob = await new Promise(resolve => fullCanvas.toBlob(b => resolve(b || blob), 'image/jpeg', 0.9));
    }

    return {
      blurScore,
      blurry: blurScore < 45,
      dHash,
      width: sw,
      height: sh,
      blob: outBlob
    };
  } finally {
    bitmap.close?.();
  }
}
