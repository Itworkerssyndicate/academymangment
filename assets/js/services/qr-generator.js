/* ============================================================
   QR-GENERATOR.JS
   ------------------------------------------------------------
   Renders QR codes for verification URLs.
   Strategy:
     1) Use window.QRCode library if loaded
     2) Fallback: QR Server API
     3) Fallback: text placeholder
   ============================================================ */
(function () {
  'use strict';

  const QRGenerator = {
    async generate(text, options = {}) {
      const size = options.size || 200;
      const ecc  = options.errorLevel || 'M';

      // 1) Native library
      try {
        if (window.QRCode && typeof window.QRCode.toDataURL === 'function') {
          return await window.QRCode.toDataURL(String(text), {
            width: size,
            margin: 1,
            errorCorrectionLevel: ecc,
          });
        }
      } catch (e) { /* noop */ }

      // 2) QR Server API
      try {
        return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&ecc=${ecc}&data=${encodeURIComponent(String(text))}`;
      } catch (e) { /* noop */ }

      // 3) Placeholder
      return this._placeholder(text, size);
    },

    async renderInto(container, text, options = {}) {
      if (!container) return;
      const url = await this.generate(text, options);
      container.innerHTML = '';

      const img = document.createElement('img');
      img.src = url;
      img.alt = 'QR Code';
      img.width  = options.size || 200;
      img.height = options.size || 200;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.style.cssText = 'max-width:100%;height:auto;display:block;';

      img.onerror = () => {
        container.innerHTML = '';
        const p = document.createElement('div');
        p.textContent = 'QR غير متاح';
        p.style.cssText = 'padding:16px;color:#666;font-size:12px;text-align:center;';
        container.appendChild(p);
      };

      container.appendChild(img);
    },

    _placeholder(text, size) {
      const short = String(text).substring(0, 20);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect fill="#fff" width="${size}" height="${size}"/><text x="50%" y="50%" text-anchor="middle" fill="#999" font-family="monospace" font-size="10">${short}</text></svg>`;
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    },
  };

  window.QRGenerator = QRGenerator;
})();
