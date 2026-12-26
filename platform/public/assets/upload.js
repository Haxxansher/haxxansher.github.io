// Sends a file to the office in parts. Used by the client portal and the office dashboard.
import { api, el, errorText, lang, t } from '/assets/app.js';

const MAX_SIZE = 15 * 1024 * 1024;
const SHRINK_OVER = 3 * 1024 * 1024;
const LONG_SIDE = 2600;
const MAX_PHOTO = 60 * 1024 * 1024; // a photo larger than this is not opened at all
const TYPES = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };

const s = t({
  en: {
    file_type: 'Please choose a PDF file or a JPG or PNG photo. If the name ends in .pdf or .jpg and this still shows, the file may be damaged.',
    file_size: 'This file is too large. The limit is 15 MB.',
    empty: 'This file is empty. Please choose another.',
    too_many: 'No more files can be added for now. Please message the office.',
    stopped: 'The upload stopped. Please choose the file again.',
    after: 'The file reached the office, but the last step did not finish.',
    preparing: 'Getting the file ready…',
    sending: 'Sending: {n}%',
    done: 'Sent to the office: {name}',
  },
  ur: {
    file_type: 'پی ڈی ایف فائل یا JPG/PNG تصویر چنیں۔ اگر فائل اسی قسم کی ہے اور پھر بھی یہ پیغام آئے تو ممکن ہے فائل خراب ہو۔',
    file_size: 'فائل بہت بڑی ہے۔ حد 15 ایم بی ہے۔',
    empty: 'یہ فائل خالی ہے۔ کوئی دوسری فائل چنیں۔',
    too_many: 'اس وقت مزید فائلیں شامل نہیں ہو سکتیں۔ دفتر کو پیغام بھیجیں۔',
    stopped: 'اپ لوڈ رک گیا۔ فائل دوبارہ چنیں۔',
    after: 'فائل دفتر پہنچ گئی ہے، لیکن آخری مرحلہ مکمل نہیں ہوا۔',
    preparing: 'فائل تیار کی جا رہی ہے…',
    sending: 'بھیجی جا رہی ہے: {n}%',
    done: 'دفتر کو بھیج دی گئی: {name}',
  },
});
const OWN = ['file_type', 'file_size', 'empty', 'too_many', 'already_uploaded', 'bad_part', 'invalid_name'];
const words = e => (OWN.includes(e?.code) ? s(['already_uploaded', 'bad_part', 'invalid_name'].includes(e.code) ? 'stopped' : e.code) : errorText(e));
const problem = code => Object.assign(new Error(code), { code });

// A large phone photo is redrawn smaller, still sharp enough to read a page. If that is not possible the original is kept.
async function shrink(file, type) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = el('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff'; // JPEG has no transparency
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const small = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85));
    if (small && small.size < file.size) return { blob: small, type: 'image/jpeg', name: file.name.replace(/\.(png|jpe?g)$/i, '') + '.jpg' };
  } catch { /* not a picture this browser can read: the server will check it */ } finally {
    bitmap?.close();
  }
  return { blob: file, type, name: file.name };
}

// Tries again twice when the fault may pass, such as a weak signal.
async function persist(send) {
  for (let attempt = 0; ; attempt++) {
    try { return await send(); } catch (e) {
      const passing = !e.status || e.status >= 500 || e.status === 408 || e.code === 'bad_part';
      if (attempt >= 2 || !passing) throw e;
      await new Promise(done => setTimeout(done, 800 * (attempt + 1)));
    }
  }
}

export async function uploadFile(file, { kind = 'document', case_id = null, client_id } = {}, onProgress = () => {}) {
  const type = Object.values(TYPES).includes(file.type) ? file.type : TYPES[file.name.split('.').pop().toLowerCase()];
  if (!type) throw problem('file_type');
  if (!file.size) throw problem('empty');
  let ready = { blob: file, type, name: file.name };
  if (type !== 'application/pdf' && file.size > SHRINK_OVER && file.size <= MAX_PHOTO) ready = await shrink(file, type);
  if (ready.blob.size > MAX_SIZE) throw problem('file_size');

  const { id, parts, part_size } = await api('POST', '/documents', {
    name: ready.name.slice(-200) || 'file', type: ready.type, size: ready.blob.size, kind, case_id, client_id,
  });
  try {
    onProgress(0);
    for (let n = 0; n < parts; n++) {
      const piece = ready.blob.slice(n * part_size, (n + 1) * part_size);
      await persist(() => api('PUT', `/documents/${id}/parts/${n}`, piece));
      onProgress((n + 1) / parts);
    }
    return (await persist(() => api('POST', `/documents/${id}/finish`, {}))).document;
  } catch (e) {
    await api('DELETE', `/documents/${id}`).catch(() => {}); // do not leave half a file behind
    throw e;
  }
}

let serial = 0;
// A button that asks for a file and sends it. `ondone(document)` may return a promise.
export function filePicker({ label, kind, case_id, client_id, ondone }) {
  const id = `upload-${++serial}`;
  const input = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png', hidden: true, tabindex: '-1' });
  const button = el('button', { type: 'button', class: 'btn line', text: label, 'aria-describedby': id, onclick: () => input.click() });
  const status = el('p', { id, class: 'upload-status', role: 'status', lang });
  const say = (message, tone) => {
    status.textContent = message;
    status.className = tone ? `notice ${tone}` : 'upload-status';
  };
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = ''; // so the same file can be chosen again
    button.disabled = true;
    say(s('preparing'));
    let sent = null;
    try {
      sent = await uploadFile(file, { kind, case_id, client_id }, done => say(s('sending', { n: Math.round(done * 100) })));
      say(s('done', { name: sent.name }), 'success');
      await ondone?.(sent);
    } catch (e) {
      if (!e?.code) console.error(e);
      say(sent ? `${s('after')} ${words(e)}` : words(e), 'error');
    } finally {
      button.disabled = false;
    }
  });
  return el('div', { class: 'upload' }, button, input, status);
}
