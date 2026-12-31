import { taille } from './cadrage.js';

const COTE = 800;
const APERCU = 1600;

function toile(l, h) {
  const t = document.createElement('canvas');
  t.width = l;
  t.height = h;
  return t;
}

/** Ouvre une photo, redressée selon son orientation EXIF. Lève une erreur si elle est illisible. */
export async function ouvrirPhoto(fichier) {
  const adresse = URL.createObjectURL(fichier);
  try {
    const image = new Image();
    image.src = adresse;
    await image.decode();
    const { naturalWidth: l, naturalHeight: h } = image;
    // Une copie réduite suit le doigt sans saccade ; l'original sert au résultat.
    const k = Math.min(1, APERCU / Math.max(l, h));
    const apercu = toile(Math.max(1, Math.round(l * k)), Math.max(1, Math.round(h * k)));
    apercu.getContext('2d').drawImage(image, 0, 0, apercu.width, apercu.height);
    // Minuscule, puis agrandie : un fond flou aux couleurs de la photo.
    const fond = toile(8, 8), carre = Math.min(l, h);
    fond.getContext('2d').drawImage(apercu, ((l - carre) / 2) * k, ((h - carre) / 2) * k, carre * k, carre * k, 0, 0, 8, 8);
    return { image, apercu, fond, l, h, fermer: () => URL.revokeObjectURL(adresse) };
  } catch (e) {
    URL.revokeObjectURL(adresse);
    throw e;
  }
}

/** Dessine la photo dans un carré de `cote` pixels, telle que la vue la cadre. */
export function dessiner(ctx, cote, photo, source, vue) {
  const t = taille(vue.zoom, photo.l, photo.h);
  ctx.fillStyle = '#fff'; // fond des images transparentes
  ctx.fillRect(0, 0, cote, cote);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo.fond, 0, 0, cote, cote);
  ctx.drawImage(source, (0.5 + vue.x - t.l / 2) * cote, (0.5 + vue.y - t.h / 2) * cote, t.l * cote, t.h * cote);
}

/** La photo cadrée, en JPEG carré de 800 px au plus, sans les données cachées de l'original. */
export async function decouper(photo, vue) {
  const visible = Math.max(photo.l, photo.h) / vue.zoom; // pixels de l'original dans un côté du carré
  const cote = Math.max(1, Math.min(COTE, Math.round(visible)));
  const t = toile(cote, cote);
  dessiner(t.getContext('2d'), cote, photo, photo.image, vue);
  const blob = await new Promise((ok) => t.toBlob(ok, 'image/jpeg', 0.82));
  if (!blob) throw new Error('Photo illisible');
  return blob;
}
