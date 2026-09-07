/**
 * Language-agnostic detection of Strapi's Media Library "asset details" dialog.
 *
 * The Media Library labels its metadata fields with translated strings — the
 * asset-id label comes from the upload plugin's `modal.file-details.id` key and
 * renders as "Asset ID" (en), "ID du média" (fr), "Datei-ID" (de),
 * "ID del medio" (es), "素材 ID" (zh)… Matching on that text only ever works in
 * English, so every helper here keys off *structure* and off attributes Strapi
 * does not translate.
 */

/** Strapi's newer asset drawer puts the id in the URL; when present it wins. */
const ASSET_ID_URL_PARAM = 'assetId';

/** Ceiling for a plausible file id — also guards against Number precision loss. */
const MAX_ASSET_ID = Number.MAX_SAFE_INTEGER;

function leafText(el: Element | null): string | null {
  if (!el || el.children.length > 0) return null;
  const text = el.textContent?.trim();
  return text ? text : null;
}

function toAssetId(text: string): number | null {
  if (!/^\d{1,15}$/.test(text)) return null;
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_ASSET_ID) return null;
  return value;
}

/**
 * Read the asset id from the metadata grid inside the dialog's <form>.
 *
 * Strapi's `ContextInfo` renders each metadata block as two sibling leaf
 * elements: a label followed by its value. Of the blocks it renders for an
 * asset, only the id is a bare integer — size carries a unit ("12KB"),
 * dimensions a separator ("800✕600"), the date is locale-formatted, the
 * extension is alphabetic and the focal point reads "x: 50% - y: 50%". So we
 * look for the label/value pair whose value is a bare integer instead of
 * looking for a label that says "Asset ID".
 */
export function readAssetIdFromForm(form: Element): number | null {
  let found: number | null = null;

  for (const el of Array.from(form.querySelectorAll('*'))) {
    const value = leafText(el);
    if (!value) continue;

    const id = toAssetId(value);
    if (id === null) continue;

    // A metadata value is always preceded by its (localized) label.
    if (!leafText(el.previousElementSibling)) continue;

    // Strapi renders the id after size/dimensions/date/extension, so if a
    // future release adds another integer block the later one is still the id.
    found = id;
  }

  return found;
}

/** Read `?assetId=` from a location-like object, if it holds a usable id. */
export function readAssetIdFromUrl(search: string): number | null {
  if (!search) return null;
  try {
    const raw = new URLSearchParams(search).get(ASSET_ID_URL_PARAM);
    return raw ? toAssetId(raw.trim()) : null;
  } catch {
    return null;
  }
}

/**
 * The asset details dialog, plus the id of the asset it is showing.
 *
 * Identified by two untranslated signals: a <form> carrying the asset fields
 * Strapi names in code (`name`, and `alternativeText`/`caption` when not
 * omitted), and a readable integer asset id. The folder dialog also has an
 * `input[name="name"]`, but its metadata blocks are a date and an
 * "N folders, M assets" string, so it never yields an id and is excluded. A
 * not-yet-uploaded asset has no id either, so pending-upload dialogs are too.
 */
export function findAssetDetailsDialog(
  root: Document | Element,
  search = ''
): { dialog: Element; form: HTMLFormElement; fileId: number } | null {
  const urlId = readAssetIdFromUrl(search);

  for (const dialog of Array.from(root.querySelectorAll('[role="dialog"]'))) {
    const form = dialog.querySelector('form');
    if (!form || !form.querySelector('input[name="name"]')) continue;

    const fileId = urlId ?? readAssetIdFromForm(form);
    if (fileId === null) continue;

    return { dialog, form: form as HTMLFormElement, fileId };
  }

  return null;
}

/** Media elements Strapi may render as the asset preview. */
const PREVIEW_MEDIA = 'img, video, audio, mux-player';

/**
 * Find (or create) the element to render the usage section into.
 *
 * The dialog body is a two-column row: the <form> on the right, the asset
 * preview on the left. We walk up from the form until we find a sibling holding
 * the preview and append inside it. Assets with no visual preview (PDF, ZIP, …)
 * render an icon rather than a media element, so we fall back to appending
 * after the form.
 */
export function getOrCreateMount(dialog: Element, form: Element): HTMLElement {
  const existing = dialog.querySelector('[data-mup]') as HTMLElement | null;
  if (existing) return existing;

  const mount = dialog.ownerDocument.createElement('div');
  mount.setAttribute('data-mup', '');

  let candidate: Element | null = form.parentElement;
  while (candidate && candidate !== dialog) {
    const parent: Element | null = candidate.parentElement;
    if (parent && parent !== dialog) {
      const previewCol = Array.from(parent.children).find(
        (s) => s !== candidate && s.querySelector(PREVIEW_MEDIA)
      ) as HTMLElement | undefined;

      if (previewCol) {
        previewCol.appendChild(mount);
        return mount;
      }
    }
    candidate = candidate.parentElement;
  }

  form.insertAdjacentElement('afterend', mount);
  return mount;
}
