/** Resize sale receipt photos in the browser before uploading them to Storage. */

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const MAX_DIMENSION = 1920;

/**
 * Convert a JPEG image into a smaller JPEG with a maximum 1920px edge.
 * @param {File} file - Original receipt photo selected by the user.
 * @returns {Promise<File>} Resized receipt suitable for the 5 MB upload limit.
 */
export async function resizeReceiptImage(file) {
  if (!(file instanceof File) || file.type !== "image/jpeg") {
    throw new Error("Choose a JPEG image for the receipt.");
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error("Choose a receipt photo smaller than 25 MB.");
  }

  let image;
  let objectUrl = "";
  try {
    if (typeof createImageBitmap === "function") {
      image = await createImageBitmap(file, { imageOrientation: "from-image" });
    } else {
      objectUrl = URL.createObjectURL(file);
      image = await loadImage(objectUrl);
    }

    let scale = Math.min(1, MAX_DIMENSION / Math.max(image.width, image.height));
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("This browser could not prepare the receipt photo.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.84, 0.76, 0.68, 0.6, 0.52]) {
        const blob = await canvasToBlob(canvas, quality);
        if (blob.size <= MAX_UPLOAD_BYTES) {
          const baseName = file.name.replace(/\.[^.]+$/, "") || "receipt";
          return new File([blob], `${baseName}.jpg`, { type: "image/jpeg", lastModified: file.lastModified });
        }
      }
      scale *= 0.8;
    }
  } finally {
    if (typeof image?.close === "function") image.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
  throw new Error("Could not reduce this receipt photo below 5 MB. Choose a smaller image.");
}

/** Load an image for browsers without createImageBitmap. */
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read the receipt photo."));
    image.src = url;
  });
}

/** Convert a canvas to a JPEG Blob. */
function canvasToBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not compress the receipt photo.")), "image/jpeg", quality);
  });
}
