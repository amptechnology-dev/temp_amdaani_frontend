// Runs synchronously on image load, before the invoice is printed. Preserve the
// original image if the host does not permit canvas access to remote pixels.
export const invoiceSignatureScript = `
window.prepareInvoiceSignature = function (image) {
  if (image.dataset.prepared) return;
  image.dataset.prepared = 'true';
  try {
    var canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    if (!canvas.width || !canvas.height) return;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);
    var pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var data = pixels.data;
    var left = canvas.width, top = canvas.height, right = -1, bottom = -1;
    for (var y = 0; y < canvas.height; y++) {
      for (var x = 0; x < canvas.width; x++) {
        var i = (y * canvas.width + x) * 4;
        var light = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
        if (light < 210) {
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
        // White remains white; darken ink without adding a grey rectangle.
        var ink = light > 235 ? 255 : Math.max(0, Math.min(255, (light - 120) * 255 / 115));
        data[i] = data[i + 1] = data[i + 2] = ink;
        data[i + 3] = 255;
      }
    }
    if (right < left || bottom < top) return;
    ctx.putImageData(pixels, 0, 0);
    var pad = Math.max(1, Math.ceil(Math.max(right - left, bottom - top) * 0.01));
    left = Math.max(0, left - pad); top = Math.max(0, top - pad);
    right = Math.min(canvas.width - 1, right + pad); bottom = Math.min(canvas.height - 1, bottom + pad);
    var output = document.createElement('canvas');
    output.width = right - left + 1; output.height = bottom - top + 1;
    output.getContext('2d').drawImage(canvas, left, top, output.width, output.height, 0, 0, output.width, output.height);
    image.dataset.cropped = 'true';
    image.src = output.toDataURL('image/png');
  } catch (error) { /* Keep the full original signature when CORS blocks pixels. */ }
};
window.retryInvoiceSignature = function (image) {
  if (image.hasAttribute('crossorigin')) {
    image.removeAttribute('crossorigin');
    image.src = image.getAttribute('data-original');
  }
};
`;
