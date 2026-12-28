const COTE = 800;

/** Recadre au centre en carré, réduit et redresse. Lève une erreur si l'image est illisible. */
export async function preparerPhoto(fichier) {
  const image = new Image();
  const adresse = URL.createObjectURL(fichier);
  try {
    image.src = adresse;
    await image.decode();
    const { naturalWidth: l, naturalHeight: ht } = image; // déjà redressés selon l'orientation EXIF
    const carre = Math.min(l, ht), cote = Math.min(carre, COTE);
    const toile = document.createElement('canvas');
    toile.width = toile.height = cote;
    const dessin = toile.getContext('2d');
    dessin.fillStyle = '#fff'; // fond des images transparentes
    dessin.fillRect(0, 0, cote, cote);
    dessin.imageSmoothingQuality = 'high';
    dessin.drawImage(image, (l - carre) / 2, (ht - carre) / 2, carre, carre, 0, 0, cote, cote);
    const blob = await new Promise((ok) => toile.toBlob(ok, 'image/jpeg', 0.82));
    if (!blob) throw new Error('Photo illisible');
    return blob;
  } finally {
    URL.revokeObjectURL(adresse);
  }
}
