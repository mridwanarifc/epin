/** Ekspor CSV & PDF yang bekerja di browser maupun APK (Capacitor). */
window.EPIN_EXPORT = (function () {
  function csv(list) {
    const cell = v => {
      let s = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(s) && typeof v !== 'number') s = "'" + s; // cegah formula Excel
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = [['ID', 'Tanggal', 'Tipe', 'Kategori', 'Akun', 'Akun Tujuan', 'Nominal', 'Catatan']]
      .concat(list.map(t => [t.id, t.tanggal, t.tipe, t.kategori, t.akun, t.akun_tujuan || '', Number(t.nominal), t.catatan || '']));
    return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  }

  // PDF teks sederhana (font Courier bawaan), tanpa pustaka tambahan
  function pdf(lines) {
    const clean = s => s.replace(/→/g, '>').replace(/[^\x20-\x7e\xa0-\xff]/g, '?').replace(/[\\()]/g, '\\$&');
    const perPage = 62;
    const pages = [];
    for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
    const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'];
    const kids = [];
    pages.forEach(p => {
      const stream = `BT /F1 8.5 Tf 12 TL 36 806 Td ${p.map(l => `(${clean(l)}) Tj T*`).join(' ')} ET`;
      const pageNo = objs.length + 1;
      kids.push(`${pageNo} 0 R`);
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageNo + 1} 0 R >>`);
      objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    });
    objs[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;
    let out = '%PDF-1.4\n';
    const offsets = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return Uint8Array.from(out, c => c.charCodeAt(0));
  }

  async function deliver(filename, bytes, mime) {
    const cap = window.Capacitor;
    if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
      const { Filesystem, Share } = cap.Plugins;
      let bin = '';
      bytes.forEach(b => { bin += String.fromCharCode(b); });
      const { uri } = await Filesystem.writeFile({ path: filename, data: btoa(bin), directory: 'CACHE' });
      await Share.share({ title: filename, files: [uri] });
      return;
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  return { csv, pdf, deliver };
})();
