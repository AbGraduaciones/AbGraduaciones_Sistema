const fs = require('fs');

function insertarAntesDeContenedor(src, targetId, bloqueHtml) {
  const idx = src.indexOf(`id="${targetId}"`);
  if (idx === -1) return null;
  const idxDiv = src.lastIndexOf('<div', idx);
  if (idxDiv === -1) return null;
  return src.slice(0, idxDiv) + bloqueHtml + '\n                ' + src.slice(idxDiv);
}

// =========================================================
// 1. ACTUALIZAR public/index.html
// =========================================================
var htmlSrc = fs.readFileSync('public/index.html', 'utf8');

// 1A. Dejar solo Camisa Personalizada vs Sin camisa en los selectores principales
htmlSrc = htmlSrc.replace(
  /<select id="fTipoPrendaNuevoAlumno"[\s\S]*?<\/select>/,
  `<select id="fTipoPrendaNuevoAlumno" class="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                    <option value="Camisa Personalizada">Camisa Personalizada ($400)</option>
                    <option value="Sin camisa">Sin camisa</option>
                  </select>`
);

htmlSrc = htmlSrc.replace(
  /<select id="fTipoPrendaSaldo"[\s\S]*?<\/select>/,
  `<select id="fTipoPrendaSaldo" class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                  <option value="Camisa Personalizada">Camisa Personalizada ($400)</option>
                  <option value="Sin camisa">Sin camisa</option>
                </select>`
);

// 1B. Insertar casilla independiente de Bata Personalizada ($450) + talla en Nuevo Alumno
if (!htmlSrc.includes('id="fIncluyeBataNuevoAlumno"')) {
  var cajaBataNuevo = `<div class="p-2.5 bg-indigo-50 border border-indigo-200 rounded-xl">
                  <label class="flex items-center gap-2 text-xs font-bold text-indigo-900 cursor-pointer">
                    <input type="checkbox" id="fIncluyeBataNuevoAlumno" class="w-4 h-4 accent-indigo-600" onchange="document.getElementById('fTallaBataNuevoAlumno').disabled = !this.checked">
                    <span>🥼 Agregar Bata Personalizada opcional ($450)</span>
                  </label>
                  <select id="fTallaBataNuevoAlumno" disabled class="w-full mt-1.5 p-2 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-slate-700 disabled:opacity-50">
                    <option value="">Selecciona talla de bata...</option>
                    <option value="XS">XS (Extra Chica)</option>
                    <option value="CH">CH (Chica)</option>
                    <option value="M">M (Mediana)</option>
                    <option value="G">G (Grande)</option>
                    <option value="XG">XG (Extra Grande)</option>
                    <option value="XXL">XXL</option>
                  </select>
                </div>`;

  var resNuevo = insertarAntesDeContenedor(htmlSrc, 'fIncluyePlayeraNuevoAlumno', cajaBataNuevo);
  if (!resNuevo) {
    throw new Error('No se encontró fIncluyePlayeraNuevoAlumno en public/index.html');
  }
  htmlSrc = resNuevo;
}

// 1C. Insertar casilla independiente de Bata Personalizada ($450) + talla en Modal Saldos
if (!htmlSrc.includes('id="fIncluyeBataSaldo"')) {
  var cajaBataSaldo = `<div class="p-2.5 bg-indigo-50 border border-indigo-200 rounded-xl">
                  <label class="flex items-center gap-2 text-xs font-bold text-indigo-900 cursor-pointer">
                    <input type="checkbox" id="fIncluyeBataSaldo" class="w-4 h-4 accent-indigo-600" onchange="document.getElementById('fTallaBataSaldo').disabled = !this.checked">
                    <span>🥼 Agregar Bata Personalizada opcional ($450)</span>
                  </label>
                  <select id="fTallaBataSaldo" disabled class="w-full mt-1.5 p-2 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-slate-700 disabled:opacity-50">
                    <option value="">Selecciona talla de bata...</option>
                    <option value="XS">XS (Extra Chica)</option>
                    <option value="CH">CH (Chica)</option>
                    <option value="M">M (Mediana)</option>
                    <option value="G">G (Grande)</option>
                    <option value="XG">XG (Extra Grande)</option>
                    <option value="XXL">XXL</option>
                  </select>
                </div>`;

  var resSaldo = insertarAntesDeContenedor(htmlSrc, 'fIncluyePlayeraSaldo', cajaBataSaldo);
  if (!resSaldo) {
    // Respaldo: insertar justo antes de fTallaCamisaSaldo si el bloque previo de playera no existía
    var idxTallaSaldo = htmlSrc.indexOf('id="fTallaCamisaSaldo"');
    if (idxTallaSaldo !== -1) {
      var idxSelSaldo = htmlSrc.lastIndexOf('<select', idxTallaSaldo);
      var bloqueCompletoSaldo = `<div id="bloquePrendasLineasSaldo" class="space-y-2 mb-2">
                <select id="fTipoPrendaSaldo" class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                  <option value="Camisa Personalizada">Camisa Personalizada ($400)</option>
                  <option value="Sin camisa">Sin camisa</option>
                </select>
                ${cajaBataSaldo}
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
      resSaldo = htmlSrc.slice(0, idxSelSaldo) + bloqueCompletoSaldo + '\n              ' + htmlSrc.slice(idxSelSaldo);
    }
  }
  if (!resSaldo) {
    throw new Error('No se encontró ni fIncluyePlayeraSaldo ni fTallaCamisaSaldo en public/index.html');
  }
  htmlSrc = resSaldo;
}

// 1D. Resetear Bata cuando se cambia a Línea Basic
if (!htmlSrc.includes('fTallaBataNuevoAlumno').includes) {
  htmlSrc = htmlSrc.replace(
    `const chkP = document.getElementById('fIncluyePlayeraNuevoAlumno');`,
    `const chkB = document.getElementById('fIncluyeBataNuevoAlumno');
          const selTB = document.getElementById('fTallaBataNuevoAlumno');
          if (chkB) chkB.checked = false;
          if (selTB) { selTB.value = ''; selTB.disabled = true; }
          const chkP = document.getElementById('fIncluyePlayeraNuevoAlumno');`
  );
}

htmlSrc = htmlSrc.replace(
  `const chkP = document.getElementById('fIncluyePlayeraSaldo');`,
  `const chkBS = document.getElementById('fIncluyeBataSaldo');
        const selTBS = document.getElementById('fTallaBataSaldo');
        if (chkBS) chkBS.checked = false;
        if (selTBS) { selTBS.value = ''; selTBS.disabled = true; }
        const chkP = document.getElementById('fIncluyePlayeraSaldo');`
);

// 1E. Cargar valores de Bata al editar un Saldo existente
if (!htmlSrc.includes('chkBataSaldo')) {
  htmlSrc = htmlSrc.replace(
    `const chkPlaySaldo = document.getElementById('fIncluyePlayeraSaldo');`,
    `const chkBataSaldo = document.getElementById('fIncluyeBataSaldo');
          const selTallaBataSaldo = document.getElementById('fTallaBataSaldo');
          const tieneBataGuardada = Boolean(datos.incluyeBata || datos.tipoPrenda === 'Bata Personalizada' || datos.tipoPrenda === 'Bata');
          if (chkBataSaldo) chkBataSaldo.checked = tieneBataGuardada;
          if (selTallaBataSaldo) {
            selTallaBataSaldo.disabled = !tieneBataGuardada;
            selTallaBataSaldo.value = datos.tallaBata || ((datos.tipoPrenda === 'Bata Personalizada' || datos.tipoPrenda === 'Bata') ? (datos.tallaCamisa || '') : '');
          }
          if (selPrenda && (datos.tipoPrenda === 'Bata Personalizada' || datos.tipoPrenda === 'Bata')) {
            selPrenda.value = 'Sin camisa';
          }
          const chkPlaySaldo = document.getElementById('fIncluyePlayeraSaldo');`
  );
}

// 1F. Guardar incluyeBata y tallaBata en Modal Saldos
if (!htmlSrc.includes('incluyeBataVal')) {
  htmlSrc = htmlSrc.replace(
    `const incluyePlayeraVal = Boolean(document.getElementById('fIncluyePlayeraSaldo')?.checked);`,
    `const incluyeBataVal = Boolean(document.getElementById('fIncluyeBataSaldo')?.checked);
          const tallaBataVal = incluyeBataVal ? (document.getElementById('fTallaBataSaldo')?.value || '') : '';
          const incluyePlayeraVal = Boolean(document.getElementById('fIncluyePlayeraSaldo')?.checked);`
  );

  htmlSrc = htmlSrc.replace(
    `saldos[idxEncontrado].incluyePlayera = incluyePlayeraVal;`,
    `saldos[idxEncontrado].incluyeBata = incluyeBataVal;
            saldos[idxEncontrado].tallaBata = tallaBataVal;
            saldos[idxEncontrado].incluyePlayera = incluyePlayeraVal;`
  );

  htmlSrc = htmlSrc.replace(
    `incluyePlayera: incluyePlayeraVal,`,
    `incluyeBata: incluyeBataVal,
              tallaBata: tallaBataVal,
              incluyePlayera: incluyePlayeraVal,`
  );
}

// 1G. Guardar incluyeBata y tallaBata en Nuevo Alumno
if (!htmlSrc.includes('ultimo.incluyeBata')) {
  htmlSrc = htmlSrc.replace(
    `const incluyePlayera = Boolean(document.getElementById('fIncluyePlayeraNuevoAlumno')?.checked);`,
    `const incluyeBata = Boolean(document.getElementById('fIncluyeBataNuevoAlumno')?.checked);
                const tallaBata = incluyeBata ? (document.getElementById('fTallaBataNuevoAlumno')?.value || '') : '';
                const incluyePlayera = Boolean(document.getElementById('fIncluyePlayeraNuevoAlumno')?.checked);`
  );

  htmlSrc = htmlSrc.replace(
    `ultimo.incluyePlayera = incluyePlayera;`,
    `ultimo.incluyeBata = incluyeBata;
                ultimo.tallaBata = tallaBata;
                ultimo.incluyePlayera = incluyePlayera;`
  );
}

// 1H. Etiqueta visual de Bata en la tabla de Saldos
if (!htmlSrc.includes('🥼 Bata')) {
  htmlSrc = htmlSrc.replace(
    `\${item.incluyePlayera ?`,
    `\${item.incluyeBata ? \` <span class="inline-block text-[10px] bg-indigo-50 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded font-bold mt-0.5">🥼 Bata\${item.tallaBata ? ' (' + item.tallaBata + ')' : ''}</span>\` : ''}\${item.incluyePlayera ?`
  );
}

if (!htmlSrc.includes('id="fIncluyeBataNuevoAlumno"') || !htmlSrc.includes('id="fIncluyeBataSaldo"')) {
  throw new Error('No se pudieron verificar ambas casillas de Bata Personalizada.');
}

fs.writeFileSync('public/index.html', htmlSrc, 'utf8');
console.log('✅ public/index.html actualizado con Bata Personalizada independiente + talla.');

// =========================================================
// 2. ACTUALIZAR backend-graduaciones/server.js
// =========================================================
var serverSrc = fs.readFileSync('backend-graduaciones/server.js', 'utf8');

if (!serverSrc.includes('incluyeBata:')) {
  serverSrc = serverSrc.replace(
    `incluyePlayera: { type: Boolean, default: false },`,
    `incluyeBata: { type: Boolean, default: false },
  tallaBata: { type: String, default: '' },
  incluyePlayera: { type: Boolean, default: false },`
  );

  serverSrc = serverSrc.replace(
    `incluyePlayera: Boolean(cta.incluyePlayera),`,
    `incluyeBata: Boolean(cta.incluyeBata),
        tallaBata: cta.tallaBata || '',
        incluyePlayera: Boolean(cta.incluyePlayera),`
  );

  serverSrc = serverSrc.replace(
    `incluyePlayera: s.incluyePlayera !== undefined ? Boolean(s.incluyePlayera) : Boolean(cuentaExistente && cuentaExistente.incluyePlayera),`,
    `incluyeBata: s.incluyeBata !== undefined ? Boolean(s.incluyeBata) : Boolean(cuentaExistente && cuentaExistente.incluyeBata),
              tallaBata: s.tallaBata !== undefined ? s.tallaBata : (cuentaExistente ? (cuentaExistente.tallaBata || '') : ''),
              incluyePlayera: s.incluyePlayera !== undefined ? Boolean(s.incluyePlayera) : Boolean(cuentaExistente && cuentaExistente.incluyePlayera),`
  );
}

var bloqueCamisaBataViejo = `        if (prendaNorm.includes('bata') && tieneTalla) {
          sumar('otro', 'BATA PERSONALIZADA', tallaCam, 1, 'BATA PERSONALIZADA');
        } else if (prendaNorm !== 'sin prenda' && !prendaNorm.includes('casco') && !prendaNorm.includes('playera') && tieneTalla) {
          sumar('playera', 'CAMISA PERSONALIZADA', tallaCam, 1, 'CAMISA PERSONALIZADA');
        }`;

var bloqueCamisaBataNuevo = `        // Camisa Personalizada ($400)
        if (prendaNorm !== 'sin camisa' && prendaNorm !== 'sin prenda' && !prendaNorm.includes('casco') && !prendaNorm.includes('playera') && !prendaNorm.includes('bata') && tieneTalla) {
          sumar('playera', 'CAMISA PERSONALIZADA', tallaCam, 1, 'CAMISA PERSONALIZADA');
        }

        // Bata Personalizada opcional ($450) independiente con su propia talla
        const tallaBat = String(cta.tallaBata || '').trim();
        const tieneTallaBat = tallaBat && tallaBat.toLowerCase() !== 'n/a' && tallaBat !== '-';
        if (cta.incluyeBata === true || prendaNorm.includes('bata') || tieneTallaBat) {
          sumar('otro', 'BATA PERSONALIZADA', tieneTallaBat ? tallaBat : (tieneTalla ? tallaCam : 'ESTANDAR'), 1, 'BATA PERSONALIZADA');
        }`;

if (serverSrc.includes(bloqueCamisaBataViejo)) {
  serverSrc = serverSrc.replace(bloqueCamisaBataViejo, bloqueCamisaBataNuevo);
}

fs.writeFileSync('backend-graduaciones/server.js', serverSrc, 'utf8');
console.log('✅ backend-graduaciones/server.js actualizado con Bata Personalizada independiente.');
