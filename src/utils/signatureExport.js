// Match the saved signature's 600 x 200 format without losing any strokes.
export const signatureExportScript = `
  window.readSignature = function () {
    if (!signaturePad || signaturePad.isEmpty()) {
      window.ReactNativeWebView.postMessage('EMPTY');
      return;
    }
    var output = document.createElement('canvas');
    output.width = 600;
    output.height = 200;
    var context = output.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 600, 200);
    var scale = Math.min(584 / canvas.width, 184 / canvas.height);
    var width = canvas.width * scale;
    var height = canvas.height * scale;
    context.drawImage(canvas, (600 - width) / 2, (200 - height) / 2, width, height);
    window.ReactNativeWebView.postMessage(output.toDataURL('image/png'));
  };
  true;
`;
