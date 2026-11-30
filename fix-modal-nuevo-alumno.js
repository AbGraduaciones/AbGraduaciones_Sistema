const fs = require('fs');
let html = fs.readFileSync('public/index.html', 'utf8');

function insertarAntesDeSelect(sourceHtml, selectId, htmlAInsertar) {
  const idxId = sourceHtml.indexOf(`id="${selectId}"`);
  if (idxId === -1) return null;
  const idxSelectStart = sourceHtml.lastIndexOf('<select', idxId);
  if (idxSelectStart === -1) return null;
  return sourceHtml.slice(0, idxSelectStart) + htmlAInsertar + '\n                ' + sourceHtml.slice(idxSelectStart);
}

// 1. Insertar bloque en Modal Nuevo Alumno si aún no está presente
if (!html.includes('id="bloquePrendasLineasAlumno"')) {
  // Limpiar restos parciales previos si existieran
  html = html.replace(/<select id="fTipoPrendaAlumno"[\s\S]*?<\/select>\s*/g, '');
  html = html.replace(/<label[^>]*>\s*<input[^>]*id="fIncluyeCascoAlumno"[\s\S]*?<\/label>\s*/g, '');

  const bloquePrendaAlumno = `<div id="bloquePrendasLineasAlumno" class="space-y-1.5 mb-2">
                <label class="block text-xs font-bold uppercase tracking-wider text-slate-500">Prenda y Opcionales (Deluxe / Prime / Elite)</label>
                <select id="fTipoPrendaAlumno" class="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                  <option value="Camisa Personalizada">Camisa Personalizada ($400)</option>
                  <option value="Bata Personalizada">Bata Personalizada ($450)</option>
                  <option value="Sin prenda">Sin camisa / bata</option>
                </select>
                <div class="p-2 bg-sky-50 border border-sky-200 rounded-xl">
                  <label class="flex items-center gap-2 text-xs font-bold text-sky-900 cursor-pointer">
                    <input type="checkbox" id="fIncluyePlayeraAlumno" class="w-3.5 h-3.5 accent-sky-600" onchange="document.getElementById('fTallaPlayeraAlumno').disabled = !this.checked">
                    <span>👕 Agregar Playera Personalizada opcional ($140)</span>
                  </label>
                  <select id="fTallaPlayeraAlumno" disabled class="w-full mt-1.5 p-1.5 bg-white border border-sky-200 rounded-lg text-xs font-semibold text-slate-700 disabled:opacity-50">
                    <option value="">Selecciona talla de playera...</option>
                    <option value="XS">XS (Extra Chica)</option>
                    <option value="CH">CH (Chica)</option>
                    <option value="M">M (Mediana)</option>
                    <option value="G">G (Grande)</option>
                    <option value="XG">XG (Extra Grande)</option>
                    <option value="XXL">XXL</option>
                  </select>
                </div>
                <label class="flex items-center gap-2 px-2 py-1.5 bg-amber-50 border border-amber-200 rounded-xl text-xs font-bold text-amber-900 cursor-pointer">
                  <input type="checkbox" id="fIncluyeCascoAlumno" class="w-3.5 h-3.5 accent-amber-600">
                  <span>⛑️ Incluye Casco Personalizado ($120)</span>
                </label>
              </div>`;

  const resAlumno = insertarAntesDeSelect(html, 'fTallaCamisaAlumno', bloquePrendaAlumno);
  if (!resAlumno) {
    throw new Error('No se encontró id="fTallaCamisaAlumno" en public/index.html');
  }
  html = resAlumno;
}

// 2. Verificar también Modal Saldos por si faltara
if (!html.includes('id="bloquePrendasLineasSaldo"')) {
  html = html.replace(/<select id="fTipoPrendaSaldo"[\s\S]*?<\/select>\s*/g, '');
  html = html.replace(/<label[^>]*>\s*<input[^>]*id="fIncluyeCascoSaldo"[\s\S]*?<\/label>\s*/g, '');

  const bloquePrendaSaldo = `<div id="bloquePrendasLineasSaldo" class="space-y-2 mb-2">
                <select id="fTipoPrendaSaldo" class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                  <option value="Camisa Personalizada">Camisa Personalizada ($400)</option>
                  <option value="Bata Personalizada">Bata Personalizada ($450)</option>
                  <option value="Sin prenda">Sin camisa / bata</option>
                </select>
                <div class="p-2.5 bg-sky-50 border border-sky-200 rounded-xl">
                  <label class="flex items-center gap-2 text-xs font-bold text-sky-900 cursor-pointer">
                    <input type="checkbox" id="fIncluyePlayeraSaldo" class="w-4 h-4 accent-sky-600" onchange="document.getElementById('fTallaPlayeraSaldo').disabled = !this.checked">
                    <span>👕 Agregar Playera Personalizada opcional ($140)</span>
                  </label>
                  <select id="fTallaPlayeraSaldo" disabled class="w-full mt-1.5 p-2 bg-white border border-sky-200 rounded-lg text-xs font-semibold text-slate-700 disabled:opacity-50">
                    <option value="">Selecciona talla de playera...</option>
                    <option value="XS">XS (Extra Chica)</option>
                    <option value="CH">CH (Chica)</option>
                    <option value="M">M (Mediana)</option>
                    <option value="G">G (Grande)</option>
                    <option value="XG">XG (Extra Grande)</option>
                    <option value="XXL">XXL</option>
                  </select>
                </div>
                <label class="flex items-center gap-2 px-2.5 py-2 bg-amber-50 border border-amber-200 rounded-xl text-xs font-bold text-amber-900 cursor-pointer">
                  <input type="checkbox" id="fIncluyeCascoSaldo" class="w-4 h-4 accent-amber-600">
                  <span>⛑️ Incluye Casco Personalizado ($120)</span>
                </label>
              </div>`;

  const resSaldo = insertarAntesDeSelect(html, 'fTallaCamisaSaldo', bloquePrendaSaldo);
  if (resSaldo) html = resSaldo;
}

// 3. Asegurar que al guardar Nuevo Alumno se lean y envíen tipoPrenda, incluyePlayera, tallaPlayera e incluyeCasco
if (!html.includes('const incluyePlayeraNuevo')) {
  html = html.replace(
    /const tallaCamisaNuevo\s*=\s*document\.getElementById\(['"]fTallaCamisaAlumno['"]\)\?\.value\s*\|\|\s*['"]['"];/,
    `const tallaCamisaNuevo = document.getElementById('fTallaCamisaAlumno')?.value || '';
                const tipoPrendaNuevo = document.getElementById('fTipoPrendaAlumno')?.value || 'Camisa Personalizada';
                const incluyePlayeraNuevo = Boolean(document.getElementById('fIncluyePlayeraAlumno')?.checked);
                const tallaPlayeraNuevo = incluyePlayeraNuevo ? (document.getElementById('fTallaPlayeraAlumno')?.value || '') : '';
                const incluyeCascoNuevo = Boolean(document.getElementById('fIncluyeCascoAlumno')?.checked);`
  );

  html = html.replace(
    /tallaCamisa:\s*tallaCamisaNuevo,/,
    `tipoPrenda: tipoPrendaNuevo,
                  tallaCamisa: tallaCamisaNuevo,
                  incluyePlayera: incluyePlayeraNuevo,
                  tallaPlayera: tallaPlayeraNuevo,
                  incluyeCasco: incluyeCascoNuevo,`
  );
}

// 4. Verificación estricta antes de guardar
if (!html.includes('id="bloquePrendasLineasAlumno"') || !html.includes('id="fIncluyePlayeraAlumno"')) {
  throw new Error('Error de verificación: el bloque no quedó insertado en Nuevo Alumno.');
}

fs.writeFileSync('public/index.html', html, 'utf8');
console.log('✅ Verificado: bloque de Camisa, Playera opcional con talla y Casco insertado en Nuevo Alumno.');
