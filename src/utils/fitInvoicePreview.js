import { invoicePreviewZoomScript } from './invoicePreviewZoom';

// Preview-only wrapper with explicit scaled scroll bounds. Print HTML is unchanged.
export const fitInvoicePreview = (html, availableWidth, initialZoom = 1) => {
  const isA5 = html?.includes('data-paper="a5"');
  const isReferenceA4 = html?.includes('data-paper="a4"');
  const isA4 = html?.includes('class="invoice-container"');
  if (!html || availableWidth <= 0) {
    return html;
  }

  const pageWidth = isA5 || isReferenceA4 ? Math.ceil(210 * 96 / 25.4) : isA4 ? 816 : availableWidth;
  return html
    .replace(
      /<meta name="viewport"[^>]*>/,
      `<meta name="viewport" content="width=${availableWidth}, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no">`,
    )
    .replace('</head>', `<style>
      @media screen {
        html { width: 100% !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; touch-action: pan-x pan-y pinch-zoom; }
        body { width: 100% !important; height: auto !important; min-height: 100%; margin: 0 !important; padding: 0 !important; overflow: visible !important; }
        #invoice-preview-stage { position: relative; display: flow-root; overflow: visible; touch-action: auto; }
        #invoice-preview-content { position: relative; left: 0; top: 0; width: ${pageWidth}px; box-sizing: border-box; padding: ${isA4 ? 8 : 0}px; display: flow-root; }
        .invoice-container { width: 800px; }
        .invoice-container table { table-layout: fixed; }
        .invoice-container th, .invoice-container td { overflow-wrap: anywhere; }
        .invoice-info-left, .invoice-info-right { min-width: 0; overflow-wrap: anywhere; }
      }
    </style></head>`)
    .replace(/(<body\b[^>]*>)/, `$1<div id="invoice-preview-stage"><div id="invoice-preview-content" data-initial-zoom="${Number(initialZoom) || 1}" data-page-width="${pageWidth}" data-viewport-width="${availableWidth}">`)
    .replace('</body>', `</div></div><script>${invoicePreviewZoomScript}</script></body>`);
};
