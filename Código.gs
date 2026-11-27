/**
 * ============================================================================
 *  ANEXO A RA311 - CUMPLIMIENTO DE MALLA
 *  Facultad de Ingeniería y Ciencias Aplicadas - Universidad de los Andes
 * ============================================================================
 *  Genera la hoja RA311_ENRIQUECIDO (copia de RA311 + columnas nuevas). RA311 no se modifica.
 *  Columnas agregadas (entre DESCRIPCION REGLA y PERIODO CURSADO):
 *    1) ESTADO ASIGNATURA ............ APROBADO / CURSANDO / DEBE
 *    2) VECES REPROBADA .............. N° de reprobaciones (RA307), aunque ya esté aprobada
 *    3) DETALLE REPROBACIONES ........ período, código y nota de cada reprobación
 *    4) CURSO INSCRITO PERIODO ACTUAL  código y nombre del curso inscrito (UG307) que cubre la regla
 *    5) NOMBRE HERRAMIENTA INTERDISC.  nombre real del curso que ocupa la HI 1/2/3
 *    6) PE VIGENTE ................... plan según hoja PE VIGENTES (CATALOGOS_ACTIVOS)
 *    7) CAMBIO A PE NUEVO ............ SÍ / CONDICIONAL / NO / NO APLICA
 *
 *  Además crea dos hojas de apoyo:
 *    - RESUMEN_CAMBIO_PE : una fila por alumno en plan anterior, con requisitos de cambio
 *                          y estado de su Concentración Tecnológica (CT).
 *    - UG307_SIN_ASIGNAR : inscripciones del período que no se pudieron asociar a una regla.
 *
 *  Lógica de asociación inscripción (UG307) -> regla pendiente (RA311 sin nota):
 *    Etapa 1: código idéntico a la regla.
 *    Etapa 2: equivalencia en HOMOLOGACIONES_PE (misma fila, títulos afines).
 *    Etapa 3: pares regla->curso observados en el propio RA311 (ej. OPT PEG, Teología III).
 *    Etapa 4: Herramientas Interdisciplinares: cursos marcados "Nhi" en la columna de la
 *             especialidad del alumno, en el catálogo que lo rige (hoja PE VIGENTES).
 *             El semestre N define la HI: 5hi -> HI 1, 6hi -> HI 2, 7hi -> HI 3.
 *             Si no hay curso "hi" inscrito, un curso de Concentración Tecnológica (CT) también
 *             cubre la HI de su posición dentro de la CT (curso 1 -> HI 1, 2 -> HI 2, 3 -> HI 3),
 *             que es como Banner homologa CT -> HI. Se prefiere la CT del alumno (UG101).
 *    Cada inscripción se usa una sola vez por alumno.
 * ============================================================================
 */

const CONFIG = {
  // ID del archivo donde está cada hoja. '' = el archivo activo.
  ARCHIVOS: {
    RA311: '',
    RA307: '',
    UG307: '',
    CATALOGOS: '',      // archivo CATALOGOS_ACTIVOS
    HOMOLOGACIONES: '', // archivo HOMOLOGACIONES_PE
    UG101: '',          // listado de alumnos vigentes (de aquí se obtiene la CT)
    CT: ''              // archivo con la hoja CT (catálogo de concentraciones)
  },
  HOJAS: {
    RA311: 'RA311',
    RA307: 'RA307',
    UG307: 'UG307',
    UG101: 'UG101',
    RA311_SALIDA: 'RA311_ENRIQUECIDO',
    PE_VIGENTES: 'PE VIGENTES',
    HOMOLOGACIONES: ['ICI', 'IOC', 'ICA', 'ICE', 'ICC', 'ICQ'],
    CT_CATALOGO: 'CT',                 // Nombre Concentración Tecnológica | Códigos | Asignatura
    RESUMEN_PE: 'RESUMEN_CAMBIO_PE',
    SIN_ASIGNAR: 'UG307_SIN_ASIGNAR'
  },

  // Período en curso. '' = el período de inscripción más alto que aparezca en UG307.
  PERIODO_ACTUAL: '',

  // Carrera Banner -> columna de especialidad en los catálogos
  ESPECIALIDAD: {
    INGI: 'ICI', INGO: 'IOC', INGA: 'ICA', INGE: 'ICE', INGC: 'ICC', INGQ: 'ICQ', ING: 'PLAN COMUN'
  },

  // Notas que cuentan como reprobación además de las numéricas < 4.0
  NOTAS_REPROBADAS: ['REP', 'R', 'N', 'NE'],
  NOTAS_APROBADAS: ['APR', 'A', 'S'],
  NOTA_MINIMA: 4.0,

  // Requisitos para cambiarse al PE 2026/2027
  REQUISITOS_CAMBIO_PE: [
    { codigo: 'ING2201', nombre: 'Probabilidades y Estadística' },
    { codigo: 'ING1204', nombre: 'Biología de los Microorganismos' }
  ],
  // Si un catálogo no aparece en PE VIGENTES, se considera plan anterior si es menor a esto
  CATALOGO_INICIO_PLAN_NUEVO: 202610,

  PREFIJO_HI: 'HERRAMIENTA INTERDISCIPLINAR',
  // Semestre del catálogo ("5hi", "6hi", "7hi") -> número de HI
  HI_SEMESTRE_A_NUMERO: { 5: 1, 6: 2, 7: 3 },
  // Si la HI que corresponde por semestre ya está ocupada, ¿usar otra HI libre? (se anota en la columna)
  HI_PERMITIR_OTRA_SI_OCUPADA: true,

  // ---- Equivalencias de código definidas por la Facultad (no están en HOMOLOGACIONES_PE) ----
  // Cada grupo se trata como un mismo curso: para reprobaciones, inscripciones, HI y CT.
  // Si un código del grupo es HI en el catálogo, todos los del grupo lo son.
  EQUIVALENCIAS_ADICIONALES: [
    { codigos: ['IOC3205', 'IOC3103'], motivo: 'Métodos Numéricos: IOC3205 (creado como HI) unificado en IOC3103' }
  ],

  // ---- Concentraciones Tecnológicas ----
  // La CT se obtiene de las columnas MENCION* de UG101: la mención cuyo nombre coincide con una CT del catálogo.
  // Cada CT exige 3 cursos. La hoja CT lista además cursos de reemplazo para carreras que ya tienen
  // uno de esos cursos en su propia malla: para esa carrera el curso "reemplaza" sale y entra "por";
  // para las demás carreras el curso "por" no se exige.
  CT_REEMPLAZOS: [
    { carrera: 'INGI', ct: 'DESARROLLO Y APLICACIONES WEB', reemplaza: ['ICC3204'], por: 'ICC3202' },
    { carrera: 'INGO', ct: 'MOVILIDAD URBANA', reemplaza: ['IOC4207', 'IOC4204'], por: 'IOC3020' },
    { carrera: 'INGO', ct: 'MODELACION MATEMATICA APLICADA', reemplaza: ['ICI3101'], por: 'ICI3202' }
  ],

  // ---- Homologación CT -> HI ----
  // Un curso de CT en la posición k de su concentración cubre la HI k (verificado en RA311: 100% de casos).
  CT_CUBRE_HI: true,
  // true: también se aceptan cursos de una CT distinta a la del alumno (Banner lo hace así).
  CT_CUBRE_HI_CUALQUIER_CT: true,

  // ---- Electivos de especialidad ----
  // Fuera del alcance de este script: las reglas de electivo solo quedan APROBADO o DEBE
  // (nunca CURSANDO) y no consumen inscripciones de UG307.
  REGEX_ELECTIVO: /ELEC\s*ESP/i,

  COLUMNAS_NUEVAS: [
    'ESTADO ASIGNATURA',
    'VECES REPROBADA',
    'DETALLE REPROBACIONES',
    'CURSO INSCRITO PERIODO ACTUAL',
    'NOMBRE HERRAMIENTA INTERDISCIPLINAR',
    'PE VIGENTE',
    'CAMBIO A PE NUEVO'
  ]
};

/* ============================== MENÚ ============================== */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Cumplimiento de Malla')
    .addItem('Anexar información a RA311', 'anexarInformacionRA311')
    .addToUi();
}

/* ============================== PRINCIPAL ============================== */

function anexarInformacionRA311() {
  const t0 = Date.now();
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // ---------- Lectura ----------
  const ra311 = leerReporte_(obtenerHoja_('RA311', CONFIG.HOJAS.RA311),
    ['RUT', 'CARRERA', 'CATALOGO', 'REGLA', 'DESCRIPCION REGLA', 'NRC', 'MATERIA', 'CURSO', 'TITULO', 'NOTA']);
  const ra307 = leerReporte_(obtenerHoja_('RA307', CONFIG.HOJAS.RA307),
    ['RUT', 'PERIODO CURSADO', 'MATERIA', 'CURSO', 'TITULO', 'NOTA']);
  const ug307 = leerReporte_(obtenerHoja_('UG307', CONFIG.HOJAS.UG307),
    ['RUT', 'MATERIA', 'CURSO', 'ASIGNATURA', 'PERIODO INSCRIPCION', 'CREDITOS']);

  const peVigentes = leerPEVigentes_();
  const catalogosHI = leerCatalogosHI_(peVigentes);
  const equiv = leerHomologaciones_();
  const observados = construirParesObservados_(ra311, equiv);
  const ct = leerCT_();

  // ---------- Índices por alumno ----------
  const C = ra311.col;
  const filasPorRut = new Map();
  ra311.datos.forEach((f, i) => {
    const rut = normRut_(f[C['RUT']]);
    if (!rut) return;
    if (!filasPorRut.has(rut)) filasPorRut.set(rut, []);
    filasPorRut.get(rut).push(i);
  });

  // Reprobaciones y aprobaciones de RA307
  const C7 = ra307.col;
  const reprobPorRut = new Map();   // rut -> Map(codigo -> [{periodo, nota}])
  const aprobCappPorRut = new Map(); // rut -> Set(codigo)
  ra307.datos.forEach(f => {
    const rut = normRut_(f[C7['RUT']]);
    const cod = codigo_(f[C7['MATERIA']], f[C7['CURSO']]);
    if (!rut || !cod) return;
    const nota = f[C7['NOTA']];
    if (esReprobada_(nota)) {
      if (!reprobPorRut.has(rut)) reprobPorRut.set(rut, new Map());
      const m = reprobPorRut.get(rut);
      if (!m.has(cod)) m.set(cod, []);
      m.get(cod).push({ periodo: String(f[C7['PERIODO CURSADO']]).trim(), nota: formatoNota_(nota) });
    } else if (esAprobada_(nota)) {
      if (!aprobCappPorRut.has(rut)) aprobCappPorRut.set(rut, new Set());
      aprobCappPorRut.get(rut).add(cod);
    }
  });

  // Inscripciones del período actual (UG307)
  const CU = ug307.col;
  let periodoActual = String(CONFIG.PERIODO_ACTUAL || '').trim();
  if (!periodoActual) {
    periodoActual = ug307.datos.reduce((mx, f) => {
      const p = parseInt(f[CU['PERIODO INSCRIPCION']], 10);
      return isNaN(p) ? mx : Math.max(mx, p);
    }, 0).toString();
  }
  const inscPorRut = new Map();
  const infoUG = new Map(); // rut -> fila (para hoja sin asignar)
  ug307.datos.forEach(f => {
    if (String(f[CU['PERIODO INSCRIPCION']]).trim() !== periodoActual) return;
    const rut = normRut_(f[CU['RUT']]);
    const cod = codigo_(f[CU['MATERIA']], f[CU['CURSO']]);
    if (!rut || !cod) return;
    if (!inscPorRut.has(rut)) inscPorRut.set(rut, []);
    if (inscPorRut.get(rut).some(x => x.cod === cod)) return; // mismo ramo en otra sección/NRC
    inscPorRut.get(rut).push({
      cod: cod, nombre: String(f[CU['ASIGNATURA']] || '').trim(), usado: false,
      creditos: parseFloat(String(f[CU['CREDITOS']]).replace(',', '.')) || 0
    });
    if (!infoUG.has(rut)) infoUG.set(rut, f);
  });

  // ---------- Procesamiento por alumno ----------
  const n = ra311.datos.length;
  const salida = Array.from({ length: n }, () => new Array(CONFIG.COLUMNAS_NUEVAS.length).fill(''));
  const resumenPE = [];
  const sinAsignar = [];

  filasPorRut.forEach((idxs, rut) => {
    const f0 = ra311.datos[idxs[0]];
    const carrera = String(f0[C['CARRERA']]).trim().toUpperCase();
    const catalogo = parseInt(f0[C['CATALOGO']], 10);
    const regla = reglaCatalogo_(peVigentes, carrera, catalogo);
    const insc = inscPorRut.get(rut) || [];
    insc.forEach(x => x.usado = false);

    const estado = {};   // idx -> 'APROBADO' | 'CURSANDO'
    const cursoAsig = {}; // idx -> {cod, nombre}
    const pendientes = [];
    idxs.forEach(i => {
      if (estaAprobada311_(ra311.datos[i], C)) estado[i] = 'APROBADO';
      else pendientes.push(i);
    });

    const tomar = (i, pred) => {
      for (const x of insc) {
        if (!x.usado && pred(x.cod)) {
          x.usado = true; estado[i] = 'CURSANDO'; cursoAsig[i] = x; return true;
        }
      }
      return false;
    };

    const esHI = i => normTxt_(ra311.datos[i][C['DESCRIPCION REGLA']]).indexOf(CONFIG.PREFIJO_HI) === 0;
    const esElectivo = i => CONFIG.REGEX_ELECTIVO.test(String(ra311.datos[i][C['REGLA']]));
    const pendNoHI = pendientes.filter(i => !esHI(i) && !esElectivo(i)); // electivos: solo APROBADO / DEBE

    // Código efectivo de cada regla: aplica CT_REEMPLAZOS a las reglas del área de CT en RA311
    // (p. ej. INGI en DDAW: la regla ICC3204 del área DDAW se cumple con ICC3202).
    const codEf = codigosEfectivos_(idxs, ra311, ct, carrera, equiv);
    const reglaCod = i => codEf.has(i) ? codEf.get(i) : codigosEn_(ra311.datos[i][C['REGLA']])[0];
    const pendHI = pendientes.filter(esHI)
      .sort((a, b) => String(ra311.datos[a][C['REGLA']]).localeCompare(String(ra311.datos[b][C['REGLA']])));

    // Etapa 1: código idéntico
    pendNoHI.forEach(i => {
      const rc = reglaCod(i);
      if (rc && !estado[i]) tomar(i, cod => cod === rc);
    });
    // Etapa 2: homologaciones
    pendNoHI.forEach(i => {
      const rc = reglaCod(i);
      const eq = rc ? equiv.get(rc) : null;
      if (eq && !estado[i]) tomar(i, cod => eq.has(cod));
    });
    // Etapa 3: pares observados en RA311
    pendNoHI.forEach(i => {
      if (codEf.has(i)) return; // regla de CT con reemplazo: solo vale el curso que la reemplaza
      const obs = observados.get(claveRegla_(ra311.datos[i][C['REGLA']]));
      if (obs && !estado[i]) tomar(i, cod => obs.has(cod));
    });
    // Etapa 4: Herramientas Interdisciplinares según catálogo que rige al alumno
    const esp = CONFIG.ESPECIALIDAD[carrera];
    const hiCat = (regla && esp && catalogosHI[regla.hoja] && catalogosHI[regla.hoja][esp]) || null;
    const notaHI = {}; // idx -> observación
    if (hiCat) {
      // 4a: cada curso HI inscrito va a la HI de su semestre
      pendHI.forEach(i => {
        const n = numeroHI_(ra311.datos[i], C);
        if (!estado[i]) tomar(i, cod => hiCat.get(cod) === n);
      });
      // 4b: homologación CT -> HI (curso k de una CT cubre la HI k)
      if (CONFIG.CT_CUBRE_HI && ct) {
        const ctAlumno = (ct.porRut.get(rut) || [])[0];
        const opciones = [];
        if (ctAlumno) opciones.push(ctAlumno);
        if (CONFIG.CT_CUBRE_HI_CUALQUIER_CT) ct.catalogo.forEach((v, k) => { if (k !== ctAlumno) opciones.push(k); });
        pendHI.forEach(i => {
          if (estado[i]) return;
          const nHI = numeroHI_(ra311.datos[i], C);
          for (const nombreCT of opciones) {
            const req = requisitosCT_(ct, nombreCT, carrera)[nHI - 1];
            if (!req) continue;
            const cods = expandirCodigos_(req.codigos, equiv);
            if (tomar(i, cod => cods.has(cod))) {
              notaHI[i] = ' [homologación CT ' + nombreCT + ', curso ' + nHI + ']';
              break;
            }
          }
        });
      }
      // 4c: si esa HI ya estaba aprobada/ocupada, se usa otra HI libre y se deja constancia
      if (CONFIG.HI_PERMITIR_OTRA_SI_OCUPADA) {
        pendHI.forEach(i => {
          if (estado[i]) return;
          if (tomar(i, cod => hiCat.has(cod))) {
            notaHI[i] = ' [catálogo: HI ' + hiCat.get(cursoAsig[i].cod) + ' ocupada]';
          }
        });
      }
    }

    // Inscripciones sin asignar (apoyo)
    insc.filter(x => !x.usado).forEach(x => {
      sinAsignar.push([rut, nombreAlumno_(f0, C), carrera, catalogo || '', x.cod, x.nombre]);
    });

    // ---- Cambio de PE ----
    const cambio = evaluarCambioPE_(rut, idxs, ra311, regla, peVigentes, carrera, catalogo,
      aprobCappPorRut.get(rut), insc);
    if (cambio.esPlanAnterior) {
      const estCT = evaluarCT_(rut, carrera, idxs, ra311, ct, equiv, aprobCappPorRut.get(rut), insc);
      resumenPE.push([rut, nombreAlumno_(f0, C), carrera, catalogo || '', cambio.peActual]
        .concat(cambio.detalle).concat([cambio.texto])
        .concat([estCT.ct, estCT.estado, estCT.avance, estCT.cursando, estCT.debe, estCT.hi]));
    }

    // ---- Escritura de columnas por fila ----
    const reprob = reprobPorRut.get(rut) || new Map();
    idxs.forEach(i => {
      const f = ra311.datos[i];
      const est = estado[i] || 'DEBE';
      const hi = esHI(i);
      const rc = reglaCod(i);

      // Claves para contar reprobaciones
      const claves = new Set();
      const agregar = cod => { if (!cod) return; claves.add(cod); (equiv.get(cod) || []).forEach(e => claves.add(e)); };
      if (!hi) agregar(rc);
      if (est === 'APROBADO') agregar(codigo_(f[C['MATERIA']], f[C['CURSO']]));
      if (est === 'CURSANDO') agregar(cursoAsig[i].cod);

      const lista = [];
      claves.forEach(k => (reprob.get(k) || []).forEach(r => lista.push(r.periodo + ' ' + k + ' (' + r.nota + ')')));
      lista.sort();

      let nombreHI = '';
      if (hi) {
        if (est === 'APROBADO') {
          nombreHI = String(f[C['TITULO']] || '').trim();
          const nCat = hiCat ? hiCat.get(codigo_(f[C['MATERIA']], f[C['CURSO']])) : null;
          if (nCat && nCat !== numeroHI_(f, C)) nombreHI += ' [catálogo: HI ' + nCat + ']';
        } else if (est === 'CURSANDO') nombreHI = cursoAsig[i].nombre + ' (cursando)' + (notaHI[i] || '');
      }

      const o = salida[i];
      o[0] = est;
      o[1] = lista.length;
      o[2] = lista.join('; ');
      o[3] = est === 'CURSANDO' ? cursoAsig[i].cod + ' - ' + cursoAsig[i].nombre : '';
      o[4] = nombreHI;
      o[5] = regla ? regla.etiqueta : '';
      o[6] = cambio.texto;
    });
  });

  // ---------- Escritura ----------
  escribirRA311Enriquecido_(ss, ra311, salida);
  escribirHoja_(ss, CONFIG.HOJAS.RESUMEN_PE,
    ['RUT', 'NOMBRE', 'CARRERA', 'CATALOGO', 'PE ACTUAL']
      .concat(CONFIG.REQUISITOS_CAMBIO_PE.map(r => r.nombre.toUpperCase()))
      .concat(['RESULTADO', 'CT', 'ESTADO CT', 'CURSOS CT APROBADOS',
        'CURSOS CT CURSANDO', 'CURSOS CT PENDIENTES (DEBE)', 'HI CUBIERTAS POR CT AL CAMBIAR']),
    resumenPE);
  escribirHoja_(ss, CONFIG.HOJAS.SIN_ASIGNAR,
    ['RUT', 'NOMBRE', 'CARRERA', 'CATALOGO', 'CODIGO INSCRITO', 'ASIGNATURA'], sinAsignar);

  const seg = Math.round((Date.now() - t0) / 1000);
  const msg = 'Listo en ' + seg + ' s. Período actual: ' + periodoActual +
    '. Alumnos: ' + filasPorRut.size + '. Inscripciones sin asignar: ' + sinAsignar.length + '.';
  Logger.log(msg);
  try { ss.toast(msg, 'Cumplimiento de Malla', 10); } catch (e) { /* ejecución sin UI */ }
}

/* ============================== CAMBIO DE PE ============================== */

function evaluarCambioPE_(rut, idxs, ra311, regla, peVigentes, carrera, catalogo, aprobCapp, insc) {
  const C = ra311.col;
  let esPlanAnterior;
  if (regla) esPlanAnterior = regla.familia === 'OLD';
  else esPlanAnterior = !isNaN(catalogo) && catalogo < CONFIG.CATALOGO_INICIO_PLAN_NUEVO;

  const peActual = regla ? regla.etiqueta : (esPlanAnterior ? 'Plan anterior (sin regla en PE VIGENTES)' : '');
  if (!esPlanAnterior) {
    return { esPlanAnterior: false, peActual: peActual, detalle: [], texto: 'NO APLICA - ya en plan vigente' };
  }

  const destino = planDestino_(peVigentes, carrera);
  const estados = CONFIG.REQUISITOS_CAMBIO_PE.map(req => {
    const aprobado = idxs.some(i => {
      const f = ra311.datos[i];
      if (!estaAprobada311_(f, C)) return false;
      return codigosEn_(f[C['REGLA']])[0] === req.codigo || codigo_(f[C['MATERIA']], f[C['CURSO']]) === req.codigo;
    }) || (aprobCapp && aprobCapp.has(req.codigo));
    if (aprobado) return 'APROBADO';
    if (insc.some(x => x.cod === req.codigo)) return 'CURSANDO';
    return 'DEBE';
  });

  const cursando = CONFIG.REQUISITOS_CAMBIO_PE.filter((r, k) => estados[k] === 'CURSANDO').map(r => r.nombre);
  const debe = CONFIG.REQUISITOS_CAMBIO_PE.filter((r, k) => estados[k] === 'DEBE').map(r => r.nombre);

  let texto;
  if (debe.length) texto = 'NO - debe ' + debe.join(' y ');
  else if (cursando.length) texto = 'CONDICIONAL - puede cambiarse a ' + destino +
    ' sujeto a aprobar ' + cursando.join(' y ') + ' (resultado fin de semestre)';
  else texto = 'SÍ - puede cambiarse a ' + destino;

  return { esPlanAnterior: true, peActual: peActual, detalle: estados, texto: texto };
}

function planDestino_(peVigentes, carrera) {
  const abiertos = peVigentes.filter(r => r.carreras.indexOf(carrera) >= 0 && r.familia !== 'OLD')
    .sort((a, b) => b.desde - a.desde);
  return abiertos.length ? abiertos[0].etiqueta : 'PE nuevo';
}

/* ============================== CONCENTRACIONES TECNOLÓGICAS ============================== */

/**
 * Lee el catálogo de CT (cada fila = un curso requerido, con códigos alternativos "X ó Y")
 * y la CT asignada a cada alumno (hoja ALUMNOS VIGENTES, columna CT).
 * Si las hojas no existen devuelve null y las columnas CT quedan como "SIN INFORMACIÓN CT".
 */
function leerCT_() {
  let shCat, shAl;
  try {
    shCat = obtenerHoja_('CT', CONFIG.HOJAS.CT_CATALOGO);
    shAl = obtenerHoja_('UG101', CONFIG.HOJAS.UG101);
  } catch (e) {
    Logger.log('CT no disponible: ' + e.message);
    return null;
  }

  // Catálogo
  const v = shCat.getDataRange().getValues();
  let h = -1;
  for (let i = 0; i < Math.min(10, v.length); i++) {
    const fila = v[i].map(normTxt_);
    if (fila.indexOf('CODIGOS') >= 0) { h = i; break; }
  }
  if (h < 0) throw new Error('Hoja "' + CONFIG.HOJAS.CT_CATALOGO + '": no se encontró la columna "Códigos".');
  const H = v[h].map(normTxt_);
  const iN = H.findIndex(x => x.indexOf('CONCENTRACION') >= 0);
  const iC = H.indexOf('CODIGOS');
  const iA = H.indexOf('ASIGNATURA');
  const catalogo = new Map(); // CT normalizada -> [{codigos:[...], nombre}]
  let actual = '';
  for (let i = h + 1; i < v.length; i++) {
    if (normTxt_(v[i][iN])) actual = normTxt_(v[i][iN]);
    if (!actual) continue;
    const cods = codigosEn_(v[i][iC]);
    if (!cods.length) continue;
    if (!catalogo.has(actual)) catalogo.set(actual, []);
    const nombre = iA >= 0 && String(v[i][iA] || '').trim() ? String(v[i][iA]).trim() : cods.join(' / ');
    catalogo.get(actual).push({ codigos: cods, nombre: nombre });
  }

  // CT por alumno desde UG101: la(s) mención(es) que coinciden con una CT del catálogo
  const al = leerReporte_(shAl, ['RUT', 'CARRERA']);
  const colsMencion = al.encabezados
    .map((x, j) => ({ k: normTxt_(x), j: j }))
    .filter(x => x.k.indexOf('MENCION') === 0)
    .map(x => x.j);
  const nombresCT = Array.from(catalogo.keys());
  const buscarCT = m => {
    if (!m) return '';
    // igual, o truncado por Banner (uno es prefijo del otro, mínimo 12 caracteres)
    return nombresCT.find(c => c === m ||
      (Math.min(c.length, m.length) >= 12 && (c.indexOf(m) === 0 || m.indexOf(c) === 0))) || '';
  };
  const porRut = new Map();
  al.datos.forEach(f => {
    const rut = normRut_(f[al.col['RUT']]);
    if (!rut) return;
    const encontradas = [];
    colsMencion.forEach(j => {
      const c = buscarCT(normTxt_(f[j]));
      if (c && encontradas.indexOf(c) < 0) encontradas.push(c);
    });
    porRut.set(rut, encontradas);
  });
  return { catalogo: catalogo, porRut: porRut };
}

/**
 * Estado de la CT del alumno, curso por curso:
 *   APROBADO : cumplido en RA311 (por regla o por curso real) o aprobado en RA307 (no usado).
 *   CURSANDO : inscrito en el período actual (UG307).
 *   DEBE     : en otro caso.
 * Se aceptan los códigos alternativos de la hoja CT y sus equivalentes en HOMOLOGACIONES_PE.
 */
function evaluarCT_(rut, carrera, idxs, ra311, ct, equiv, aprobCapp, insc) {
  const r = { ct: '', estado: '', avance: '', cursando: '', debe: '', hi: '' };
  if (!ct) { r.estado = 'SIN INFORMACIÓN CT'; return r; }
  if (!ct.porRut.has(rut)) { r.estado = 'ALUMNO NO ESTÁ EN UG101'; return r; }

  const lista = ct.porRut.get(rut);
  if (!lista.length) { r.estado = 'SIN CT ASIGNADA'; return r; }
  const ctNorm = lista[0];
  r.ct = lista.join(' + ');
  if (lista.length > 1) r.estado = 'REVISAR: más de una CT en UG101. ';

  const requisitos = requisitosCT_(ct, ctNorm, carrera);

  // Códigos aprobados por el alumno
  const C = ra311.col;
  const aprobados = new Set(aprobCapp ? Array.from(aprobCapp) : []);
  idxs.forEach(i => {
    const f = ra311.datos[i];
    if (!estaAprobada311_(f, C)) return;
    const rc = codigosEn_(f[C['REGLA']])[0];
    if (rc) aprobados.add(rc);
    const cod = codigo_(f[C['MATERIA']], f[C['CURSO']]);
    if (cod) aprobados.add(cod);
  });
  const inscritos = new Set(insc.map(x => x.cod));

  const ap = [], cu = [], de = [], hi = [];
  requisitos.forEach((req, k) => {
    const cods = expandirCodigos_(req.codigos, equiv);
    const etiqueta = req.codigos.join('/') + ' ' + req.nombre;
    let est;
    if (Array.from(cods).some(c => aprobados.has(c))) { ap.push(etiqueta); est = 'APROBADO'; }
    else if (Array.from(cods).some(c => inscritos.has(c))) { cu.push(etiqueta); est = 'CURSANDO'; }
    else { de.push(etiqueta); est = 'DEBE'; }
    hi.push('HI ' + (k + 1) + ' <- ' + req.codigos.join('/') + ' (' + est + ')');
  });
  r.hi = hi.join('; ');

  const faltan = cu.length + de.length;
  let est;
  if (faltan === 0) est = 'CT COMPLETA';
  else {
    est = (faltan === 1 ? 'FALTA 1 CURSO' : 'FALTAN ' + faltan + ' CURSOS');
    if (cu.length && !de.length) est += ' (todos en curso: completa si aprueba)';
    else if (cu.length) est += ' (' + cu.length + ' en curso)';
  }
  r.estado += est;
  r.avance = ap.length + ' de ' + requisitos.length;
  r.cursando = cu.join('; ');
  r.debe = de.join('; ');
  return r;
}

/**
 * Detecta en RA311 el área de CT del alumno (área cuyas reglas son todas cursos de una misma CT,
 * mínimo 2) y, si existe un reemplazo para su carrera en esa CT, devuelve Map(idx -> código efectivo).
 * Así la regla de Banner (ej. DDAW ICC3204) se compara contra el curso que realmente le corresponde
 * (ICC3202), sin tocar la regla homónima de su propia malla (ICI3.2 Bases de Datos).
 */
function codigosEfectivos_(idxs, ra311, ct, carrera, equiv) {
  const res = new Map();
  if (!ct) return res;
  const C = ra311.col;
  const reemplazos = CONFIG.CT_REEMPLAZOS.filter(x => x.carrera === carrera);
  if (!reemplazos.length) return res;

  // reglas por área
  const porArea = new Map();
  idxs.forEach(i => {
    const area = normTxt_(ra311.datos[i][C['AREA']]);
    const rc = codigosEn_(ra311.datos[i][C['REGLA']])[0];
    if (!area || !rc) return;
    if (!porArea.has(area)) porArea.set(area, []);
    porArea.get(area).push({ i: i, rc: rc });
  });

  reemplazos.forEach(rz => {
    const ctNorm = normTxt_(rz.ct);
    if (!ct.catalogo.has(ctNorm)) return;
    const codsCT = new Set();
    ct.catalogo.get(ctNorm).forEach(req => expandirCodigos_(req.codigos, equiv).forEach(c => codsCT.add(c)));
    porArea.forEach(lista => {
      if (lista.length < 2 || !lista.every(x => codsCT.has(x.rc))) return; // no es el área de esta CT
      lista.forEach(x => { if (rz.reemplaza.indexOf(x.rc) >= 0) res.set(x.i, rz.por); });
    });
  });
  return res;
}

/** Cursos exigidos de una CT para una carrera, en orden (posición k = HI k). */
function requisitosCT_(ct, ctNorm, carrera) {
  if (!ct || !ct.catalogo.has(ctNorm)) return [];
  const reglasCT = CONFIG.CT_REEMPLAZOS.filter(x => normTxt_(x.ct) === ctNorm);
  const propias = reglasCT.filter(x => x.carrera === carrera);
  const sale = new Set(), entra = new Set(), soloReemplazo = new Set();
  reglasCT.forEach(x => soloReemplazo.add(x.por));
  propias.forEach(x => { x.reemplaza.forEach(c => sale.add(c)); entra.add(x.por); });
  return ct.catalogo.get(ctNorm).filter(req => {
    if (req.codigos.some(c => sale.has(c))) return false;
    if (req.codigos.every(c => soloReemplazo.has(c)) && !req.codigos.some(c => entra.has(c))) return false;
    return true;
  });
}

function expandirCodigos_(codigos, equiv) {
  const cods = new Set();
  codigos.forEach(c => { cods.add(c); (equiv.get(c) || []).forEach(e => cods.add(e)); });
  return cods;
}

/* ============================== CATÁLOGOS ============================== */

function leerPEVigentes_() {
  const sh = obtenerHoja_('CATALOGOS', CONFIG.HOJAS.PE_VIGENTES);
  const r = leerReporte_(sh, ['CARRERA', 'CATALOGO_DESDE', 'CATALOGO_HASTA', 'FAMILIA', 'ETIQUETA_MENSAJE', 'HOJA_CATALOGO']);
  const C = r.col;
  return r.datos.filter(f => String(f[C['CARRERA']]).trim()).map(f => ({
    carreras: String(f[C['CARRERA']]).split(',').map(s => s.trim().toUpperCase()),
    desde: parseInt(f[C['CATALOGO_DESDE']], 10) || 0,
    hasta: parseInt(f[C['CATALOGO_HASTA']], 10) || 999999,
    familia: String(f[C['FAMILIA']]).trim().toUpperCase(),
    etiqueta: String(f[C['ETIQUETA_MENSAJE']]).trim(),
    hoja: String(f[C['HOJA_CATALOGO']]).trim()
  }));
}

function reglaCatalogo_(peVigentes, carrera, catalogo) {
  if (isNaN(catalogo)) return null;
  return peVigentes.find(r => r.carreras.indexOf(carrera) >= 0 && catalogo >= r.desde && catalogo <= r.hasta) || null;
}

/** Devuelve { 'CATALOGO PE2027': { ICI: Map(codigo -> N° de HI), ... }, ... } */
function leerCatalogosHI_(peVigentes) {
  const res = {};
  const hojas = Array.from(new Set(peVigentes.map(r => r.hoja).filter(Boolean)));
  hojas.forEach(nombre => {
    let sh;
    try { sh = obtenerHoja_('CATALOGOS', nombre); } catch (e) { return; }
    const v = sh.getDataRange().getValues();
    let h = -1;
    for (let i = 0; i < Math.min(15, v.length); i++) {
      const fila = v[i].map(normTxt_);
      if (fila.indexOf('MATERIA') >= 0 && fila.indexOf('CURSO') >= 0) { h = i; break; }
    }
    if (h < 0) return;
    const H = v[h].map(normTxt_);
    const iM = H.indexOf('MATERIA'), iC = H.indexOf('CURSO');
    const porEsp = {};
    Object.values(CONFIG.ESPECIALIDAD).forEach(esp => {
      const j = H.indexOf(esp);
      if (j < 0) return;
      porEsp[esp] = new Map(); // codigo -> número de HI (1, 2, 3)
      for (let i = h + 1; i < v.length; i++) {
        const cod = codigo_(v[i][iM], v[i][iC]);
        const m = String(v[i][j]).match(/(\d+)\s*hi/i);
        if (!cod || !m) continue;
        const n = CONFIG.HI_SEMESTRE_A_NUMERO[parseInt(m[1], 10)];
        if (n) porEsp[esp].set(cod, n);
      }
    });
    // Si un código de un grupo de EQUIVALENCIAS_ADICIONALES es HI, todo el grupo lo es (misma HI)
    Object.keys(porEsp).forEach(esp => {
      CONFIG.EQUIVALENCIAS_ADICIONALES.forEach(g => {
        const cods = g.codigos.map(c => codigosEn_(c)[0]).filter(Boolean);
        const base = cods.find(c => porEsp[esp].has(c));
        if (base) cods.forEach(c => { if (!porEsp[esp].has(c)) porEsp[esp].set(c, porEsp[esp].get(base)); });
      });
    });
    res[nombre] = porEsp;
  });
  return res;
}

/* ============================== HOMOLOGACIONES ============================== */

/**
 * En cada hoja (ICI, IOC, ...) cada fila relaciona códigos equivalentes entre planes.
 * Se vinculan códigos de la misma fila cuyos títulos comparten raíz (evita relaciones
 * de convalidación por cambio de malla, ej. Biología de los Microorganismos <-> Teoría de Probabilidades).
 */
function leerHomologaciones_() {
  const equiv = new Map();
  const add = (a, b) => { if (!equiv.has(a)) equiv.set(a, new Set([a])); equiv.get(a).add(b); };
  CONFIG.HOJAS.HOMOLOGACIONES.forEach(nombre => {
    let sh;
    try { sh = obtenerHoja_('HOMOLOGACIONES', nombre); } catch (e) { return; }
    const v = sh.getDataRange().getValues();
    let h = -1;
    for (let i = 0; i < Math.min(10, v.length); i++) {
      if (v[i].some(x => normTxt_(x) === 'CODIGO')) { h = i; break; }
    }
    if (h < 0) return;
    const cols = [];
    v[h].forEach((x, j) => { if (normTxt_(x) === 'CODIGO') cols.push(j); });
    for (let i = h + 1; i < v.length; i++) {
      const items = [];
      cols.forEach(j => codigosEn_(v[i][j]).forEach(cod => items.push({ cod: cod, tit: v[i][j + 1] })));
      items.forEach(a => items.forEach(b => {
        if (a.cod === b.cod || titulosAfines_(a.tit, b.tit)) add(a.cod, b.cod);
      }));
    }
  });
  // Equivalencias definidas en CONFIG (sin filtro de títulos)
  CONFIG.EQUIVALENCIAS_ADICIONALES.forEach(g => {
    const cods = g.codigos.map(c => codigosEn_(c)[0]).filter(Boolean);
    cods.forEach(a => cods.forEach(b => add(a, b)));
  });
  return equiv;
}

/**
 * Pares regla -> curso usados en RA311 por cualquier alumno. Para reglas con código se acepta
 * el par sólo si el curso es equivalente, de título afín, o no es a su vez un curso de malla.
 */
function construirParesObservados_(ra311, equiv) {
  const C = ra311.col;
  const codigosRegla = new Set();
  ra311.datos.forEach(f => codigosEn_(f[C['REGLA']]).slice(0, 1).forEach(c => codigosRegla.add(c)));
  const obs = new Map();
  ra311.datos.forEach(f => {
    if (!estaAprobada311_(f, C)) return;
    if (normTxt_(f[C['DESCRIPCION REGLA']]).indexOf(CONFIG.PREFIJO_HI) === 0) return;
    const cod = codigo_(f[C['MATERIA']], f[C['CURSO']]);
    if (!cod) return;
    const regla = f[C['REGLA']];
    const rc = codigosEn_(regla)[0];
    if (rc && rc !== cod) {
      const ok = (equiv.get(rc) && equiv.get(rc).has(cod)) ||
        titulosAfines_(f[C['DESCRIPCION REGLA']], f[C['TITULO']]) ||
        !codigosRegla.has(cod);
      if (!ok) return;
    }
    const k = claveRegla_(regla);
    if (!obs.has(k)) obs.set(k, new Set());
    obs.get(k).add(cod);
  });
  return obs;
}

/* ============================== LECTURA / ESCRITURA ============================== */

function obtenerHoja_(fuente, nombre) {
  const id = CONFIG.ARCHIVOS[fuente];
  const ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(nombre);
  if (!sh) throw new Error('No se encontró la hoja "' + nombre + '" (' + fuente + ').');
  return sh;
}

/** Lee un reporte Banner detectando la fila de encabezados (los reportes traen títulos arriba). */
function leerReporte_(sh, requeridas) {
  const v = sh.getDataRange().getValues();
  const req = requeridas.map(normTxt_);
  let h = -1;
  for (let i = 0; i < Math.min(20, v.length); i++) {
    const fila = v[i].map(normTxt_);
    if (req.every(r => fila.indexOf(r) >= 0)) { h = i; break; }
  }
  if (h < 0) throw new Error('Hoja "' + sh.getName() + '": no se encontraron los encabezados ' + requeridas.join(', '));
  const col = {};
  v[h].forEach((x, j) => { const k = normTxt_(x); if (k && !(k in col)) col[k] = j; });
  requeridas.forEach(r => col[r] = col[normTxt_(r)]);
  const datos = v.slice(h + 1).filter(f => f.some(x => x !== '' && x !== null));
  return { hoja: sh, filaEncabezado: h + 1, col: col, encabezados: v[h], datos: datos, nFilasHoja: v.length - h - 1 };
}

/**
 * Crea la hoja RA311_ENRIQUECIDO: encabezados y filas de RA311 + columnas nuevas.
 * RA311 no se modifica. Las columnas que en RA311 son texto (RUT, CURSO, PERIODO...) se
 * escriben como texto para no perder ceros a la izquierda.
 */
function escribirRA311Enriquecido_(ss, ra311, salida) {
  // Columnas originales: hasta el último encabezado no vacío (sin columnas de corridas antiguas)
  const enc = ra311.encabezados.map(normTxt_);
  const nuevas = new Set(CONFIG.COLUMNAS_NUEVAS.map(normTxt_));
  let ancho = 0;
  enc.forEach((x, j) => { if (x && !nuevas.has(x)) ancho = j + 1; });

  // Posición de inserción: inmediatamente después de DESCRIPCION REGLA
  const iDesc = enc.indexOf('DESCRIPCION REGLA');
  const corte = iDesc >= 0 && iDesc < ancho ? iDesc + 1 : ancho;
  const nNuevas = CONFIG.COLUMNAS_NUEVAS.length;

  const original = ra311.encabezados.slice(0, ancho).map(x => x === null ? '' : x);
  const encabezados = original.slice(0, corte).concat(CONFIG.COLUMNAS_NUEVAS, original.slice(corte));
  const filas = ra311.datos.map((f, i) => {
    const base = f.slice(0, ancho);
    while (base.length < ancho) base.push('');
    return base.slice(0, corte).concat(salida[i], base.slice(corte));
  });

  let sh = ss.getSheetByName(CONFIG.HOJAS.RA311_SALIDA);
  if (sh) ss.deleteSheet(sh);
  sh = ss.insertSheet(CONFIG.HOJAS.RA311_SALIDA);
  const nCols = encabezados.length;
  const nFilas = filas.length + 1;
  if (sh.getMaxColumns() < nCols) sh.insertColumnsAfter(sh.getMaxColumns(), nCols - sh.getMaxColumns());
  if (sh.getMaxRows() < nFilas) sh.insertRowsAfter(sh.getMaxRows(), nFilas - sh.getMaxRows());

  // Formato texto: columnas que en RA311 son texto numérico (RUT, CURSO, PERIODO...) y las nuevas
  // (salvo VECES REPROBADA), para no perder ceros a la izquierda.
  const muestra = ra311.datos.slice(0, 500);
  for (let j = 0; j < nCols; j++) {
    let esTexto;
    if (j >= corte && j < corte + nNuevas) {
      esTexto = encabezados[j] !== 'VECES REPROBADA';
    } else {
      const jOrig = j < corte ? j : j - nNuevas;
      esTexto = muestra.some(f => typeof f[jOrig] === 'string' && /^\d+$/.test(f[jOrig].trim()));
    }
    if (esTexto && filas.length) sh.getRange(2, j + 1, filas.length, 1).setNumberFormat('@');
  }

  sh.getRange(1, 1, 1, nCols).setValues([encabezados]).setFontWeight('bold').setBackground('#d9e1f2');
  sh.getRange(1, corte + 1, 1, nNuevas).setBackground('#fff2cc');
  const BLOQUE = 15000;
  for (let i = 0; i < filas.length; i += BLOQUE) {
    const trozo = filas.slice(i, i + BLOQUE);
    sh.getRange(i + 2, 1, trozo.length, nCols).setValues(trozo);
    SpreadsheetApp.flush();
  }
  sh.setFrozenRows(1);
}

function escribirHoja_(ss, nombre, encabezados, filas) {
  let sh = ss.getSheetByName(nombre);
  if (!sh) sh = ss.insertSheet(nombre); else sh.clear();
  sh.getRange(1, 1, 1, encabezados.length).setValues([encabezados]).setFontWeight('bold').setBackground('#d9e1f2');
  if (filas.length) sh.getRange(2, 1, filas.length, encabezados.length).setValues(filas);
  sh.setFrozenRows(1);
}

/* ============================== UTILIDADES ============================== */

function normTxt_(s) {
  return String(s === null || s === undefined ? '' : s)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ').trim().toUpperCase();
}

function normRut_(r) {
  return String(r === null || r === undefined ? '' : r).replace(/[^0-9Kk]/g, '').toUpperCase().replace(/^0+/, '');
}

function codigo_(materia, curso) {
  const m = String(materia === null || materia === undefined ? '' : materia).trim().toUpperCase();
  let c = String(curso === null || curso === undefined ? '' : curso).trim();
  if (!m || !c) return '';
  if (/^\d+$/.test(c)) c = c.padStart(4, '0');
  return m + c;
}

/** Extrae códigos tipo ING1204 / ICE 5106 / "2 ICA3240" / "ICE5203 o ICE0015" */
function codigosEn_(s) {
  const out = [];
  const re = /([A-Z]{3,4})\s?(\d{4})/g;
  let m;
  const t = String(s === null || s === undefined ? '' : s).toUpperCase();
  while ((m = re.exec(t)) !== null) out.push(m[1] + m[2]);
  return out;
}

function claveRegla_(regla) { return normTxt_(regla); }

/** Número de la HI de una fila RA311 ("HERRAMIENTA INTERDISCIPLINAR 2" / "HI ING 02" -> 2). */
function numeroHI_(f, C) {
  const m = normTxt_(f[C['DESCRIPCION REGLA']]).match(/(\d+)\s*$/) || normTxt_(f[C['REGLA']]).match(/(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : null;
}

const PALABRAS_VACIAS_ = ['PARA', 'CON', 'DEL', 'LOS', 'LAS', 'INTRODUCCION', 'INTR', 'TALLER',
  'APLICADA', 'APLICADO', 'FUNDAMENTOS', 'FUND', 'INGENIERIA'];

function raices_(t) {
  return new Set(normTxt_(t).split(/[^A-Z]+/)
    .filter(w => w.length >= 4 && PALABRAS_VACIAS_.indexOf(w) < 0)
    .map(w => w.substring(0, 5)));
}

function titulosAfines_(a, b) {
  const ra = raices_(a), rb = raices_(b);
  for (const x of ra) if (rb.has(x)) return true;
  return false;
}

function valorNota_(nota) {
  if (typeof nota === 'number') return nota;
  const t = String(nota || '').trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? parseFloat(t) : NaN;
}

function esReprobada_(nota) {
  const t = normTxt_(nota);
  if (CONFIG.NOTAS_REPROBADAS.indexOf(t) >= 0) return true;
  const x = valorNota_(nota);
  return !isNaN(x) && x < CONFIG.NOTA_MINIMA;
}

function esAprobada_(nota) {
  const t = normTxt_(nota);
  if (CONFIG.NOTAS_APROBADAS.indexOf(t) >= 0) return true;
  const x = valorNota_(nota);
  return !isNaN(x) && x >= CONFIG.NOTA_MINIMA;
}

function formatoNota_(nota) {
  const x = valorNota_(nota);
  return isNaN(x) ? normTxt_(nota) : x.toFixed(1);
}

/** En RA311 una regla está cumplida si tiene nota final (algunas convalidaciones no traen NRC). */
function estaAprobada311_(f, C) {
  const nota = f[C['NOTA']];
  const mat = f[C['MATERIA']];
  return (nota !== '' && nota !== null) || (mat !== '' && mat !== null);
}

function nombreAlumno_(f, C) {
  return [f[C['PATERNO']], f[C['MATERNO']], f[C['NOMBRE']]]
    .filter(x => x !== undefined && x !== null && x !== '').join(' ');
}
