require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const PDFDocument = require('pdfkit');
const { MercadoPagoConfig, Preference, Payment } = require('mercadopago');

let bcrypt;
try {
  bcrypt = require('bcryptjs');
} catch (e) {
  console.warn('⚠️ Advertencia al cargar bcryptjs:', e.message);
}

const app = express();
const PORT = process.env.PORT || 3000;

const mpClient = process.env.MERCADOPAGO_ACCESS_TOKEN
  ? new MercadoPagoConfig({ accessToken: process.env.MERCADOPAGO_ACCESS_TOKEN })
  : null;

const codigosOtpTemporales = new Map();

const cargarModelo = (rutas) => {
  for (const r of rutas) {
    try {
      return require(r);
    } catch (e) {
      if (e.code !== 'MODULE_NOT_FOUND') {
        console.warn(`Aviso al cargar modelo ${r}:`, e.message);
      }
    }
  }
  return null;
};

const GrupoSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true },
  institucion: { type: String, trim: true, default: '' },
  carrera: { type: String, trim: true, default: '' },
  preciosPaquetes: { type: mongoose.Schema.Types.Mixed, default: {} },
  exclusiones: {
    sinCena: { type: Boolean, default: false },
    sinAfter: { type: Boolean, default: false },
    sinCalenda: { type: Boolean, default: false }
  },
  prendasIncluidas: {
    camisa: { type: Boolean, default: true },
    bata: { type: Boolean, default: true },
    playera: { type: Boolean, default: true },
    casco: { type: Boolean, default: true }
  },
  reglasGrupo: {
    modalidad: { type: String, default: "estandar" },
    permitirIntercambio: { type: Boolean, default: false },
    intercambios: { type: [String], default: [] },
    habilitarMarco: { type: Boolean, default: true },
    habilitarEsculturaPlaca: { type: Boolean, default: true },
    habilitarPanoramica: { type: Boolean, default: true },
    habilitarAnilloPersonalizador: { type: Boolean, default: true },
    habilitarAgradecimiento: { type: Boolean, default: true },
    habilitarExtras: { type: Boolean, default: true },
    habilitarCharola: { type: Boolean, default: true },
    precioExtraAnillo: { type: Number, default: 0 },
    precioExtraPersonalizador: { type: Number, default: 0 },
    fechaLimiteCambios: { type: String, default: "" },
    fechaLimiteLiquidacion: { type: String, default: "" },
    checklistFotos: { type: [String], default: [] }
  },
  activo: { type: Boolean, default: true }
}, { strict: false, timestamps: true });

const Grupo = cargarModelo(['./models/Grupo', './models/grupo']) || mongoose.model('Grupo', GrupoSchema);

const Cliente = cargarModelo(['./models/Cliente', './models/cliente', './models/Clientes', './models/clientes']) || mongoose.model('Cliente', new mongoose.Schema({
  id: String,
  nombre: String,
  email: { type: String, default: '' },
  telefono: String,
  universidad: String,
  facultad: String,
  escuela: String,
  generacion: { type: String, default: '' },
  grupoId: { type: mongoose.Schema.Types.Mixed, default: null },
  grupoNombre: { type: String, default: '' }
}, { strict: false, timestamps: true }));

const Cuenta = cargarModelo(['./models/Cuenta', './models/cuenta', './models/Cuentas', './models/cuentas']) || mongoose.model('Cuenta', new mongoose.Schema({
  id: String,
  cliente: mongoose.Schema.Types.Mixed,
  alumno: String,
  paquete: String,
  colorMarco: { type: String, default: '' },
  observaciones: { type: String, default: '' },
  monto: Number,
  saldo: Number,
  pagos: [Number],
  entregas: mongoose.Schema.Types.Mixed,
  eleccionEspecial: String,
  cargoExtraRegalia: { type: Number, default: 0 },
  generacion: { type: String, default: '' },
  especialidadEscultura: { type: String, default: '' },
  modeloAnillo: { type: String, default: '' },
  obsequioCalenda: { type: String, default: '' },
  tipoPanoramica: { type: String, default: '' },
  tipoPrenda: { type: String, default: 'Camisa Personalizada' },
  incluyePlayera: { type: Boolean, default: false },
  tallaPlayera: { type: String, default: '' },
  incluyeCasco: { type: Boolean, default: false },
  incluyeCamisa: { type: Boolean, default: false },
  tallaCamisa: { type: String, default: '' },
  incluyeBata: { type: Boolean, default: false },
  tallaBata: { type: String, default: '' },
  incluyePlayera: { type: Boolean, default: false },
  tallaPlayera: { type: String, default: '' },
  incluyeCasco: { type: Boolean, default: false },
  tallaCasco: { type: String, default: '' },
  extraFotoAgradecimiento: { type: Boolean, default: false },
  precioFotoAgradecimiento: { type: Number, default: 0 },
  extraDiplomaMarco: { type: Boolean, default: false },
  precioDiplomaMarco: { type: Number, default: 0 },
  modeloAgradecimiento: { type: String, default: '' },
  textoAgradecimientoPersonalizado: { type: String, default: '' },
  dirigidoAgradecimiento: { type: String, default: '' },
  extraModeloAgradecimiento: { type: String, default: '' },
  extraTextoAgradecimientoPersonalizado: { type: String, default: '' },
  extraDirigidoAgradecimiento: { type: String, default: '' },
  extraMarcoAgradecimiento: { type: String, default: '' },
  extraColorMarcoAgradecimiento: { type: String, default: '' },
  extraMarcoDiploma: { type: String, default: '' },
  extraColorMarcoDiploma: { type: String, default: '' },
  tallaAnillo: { type: String, default: '' },
  rolGrupo: { type: String, default: "regular" },
  esContadoEfectivo: Boolean,
  pagada: Boolean,
  grupoId: { type: mongoose.Schema.Types.Mixed, default: null },
  grupoNombre: { type: String, default: '' }
}, { strict: false, timestamps: true }));

const Pago = cargarModelo(['./models/Pago', './models/pago', './models/Pagos', './models/pagos']) || mongoose.model('Pago', new mongoose.Schema({
  id: String,
  cuenta: mongoose.Schema.Types.Mixed,
  cliente: mongoose.Schema.Types.Mixed,
  alumno: String,
  concepto: String,
  monto: Number,
  fecha: Date,
  metodoPago: String,
  grupoId: { type: mongoose.Schema.Types.Mixed, default: null },
  notas: String
}, { strict: false, timestamps: true }));

const Egreso = cargarModelo(['./models/Egreso', './models/egreso']) || mongoose.model('Egreso', new mongoose.Schema({
  concepto: { type: String, required: true, trim: true },
  monto: { type: Number, required: true },
  categoria: { type: String, default: 'Operativo' },
  fecha: { type: Date, default: Date.now },
  grupoId: { type: mongoose.Schema.Types.Mixed, default: null },
  grupoNombre: { type: String, default: '' },
  notas: { type: String, default: '' }
}, { strict: false, timestamps: true }));

const Usuario = cargarModelo(['./models/Usuario', './models/usuario', './models/Usuarios', './models/usuarios']) || mongoose.model('Usuario', new mongoose.Schema({
  nombre: { type: String, required: true, trim: true },
  usuario: { type: String, required: true, unique: true, trim: true, lowercase: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  telefono: { type: String, trim: true },
  password: { type: String, required: true },
  rol: { type: String, enum: ['admin', 'staff'], default: 'staff' },
  activo: { type: Boolean, default: true }
}, { timestamps: true }));

// ==========================================
// MODELOS: INVENTARIO, PROVEEDORES Y COMPRAS
// ==========================================

const ProveedorSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true },
  categoria: {
    type: String,
    enum: ['marcos', 'anillos', 'playeras', 'personalizadores', 'otros'],
    default: 'marcos'
  },
  telefono: { type: String, trim: true, default: '' },
  diasProduccionDefault: { type: Number, default: 15 },
  notas: { type: String, default: '' },
  activo: { type: Boolean, default: true }
}, { strict: false, timestamps: true });

const Proveedor = cargarModelo(['./models/Proveedor', './models/proveedor']) || mongoose.model('Proveedor', ProveedorSchema);

const EquivalenciaProveedorSchema = new mongoose.Schema({
  proveedorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Proveedor', required: true },
  nombreProveedor: { type: String, required: true, trim: true },
  colorProveedor: { type: String, default: '', trim: true },
  costoUnitario: { type: Number, required: true, min: 0 },
  diasProduccion: { type: Number, default: 15 }
}, { _id: false });

const CatalogoInsumoSchema = new mongoose.Schema({
  categoria: {
    type: String,
    enum: ['marco', 'diploma', 'anillo', 'playera', 'personalizador', 'otro'],
    required: true
  },
  linea: { type: String, default: '', trim: true },
  modeloInterno: { type: String, required: true, trim: true },
  colorInterno: { type: String, default: '', trim: true },
  tamanoOTalla: { type: String, required: true, trim: true },
  stockDisponible: { type: Number, default: 0, min: 0 },
  equivalencias: [EquivalenciaProveedorSchema],
  activo: { type: Boolean, default: true }
}, { timestamps: true });

CatalogoInsumoSchema.index({ categoria: 1, modeloInterno: 1, tamanoOTalla: 1 });

const CatalogoInsumo = cargarModelo(['./models/CatalogoInsumo', './models/catalogoInsumo']) || mongoose.model('CatalogoInsumo', CatalogoInsumoSchema);

const ItemOrdenSchema = new mongoose.Schema({
  insumoId: { type: mongoose.Schema.Types.ObjectId, ref: 'CatalogoInsumo', default: null },
  categoria: { type: String, default: 'marco' },
  nombreInterno: { type: String, required: true },
  nombreProveedor: { type: String, required: true },
  colorProveedor: { type: String, default: '' },
  tamanoOTalla: { type: String, required: true },
  cantidadRequerida: { type: Number, required: true, min: 1 },
  stockUsado: { type: Number, default: 0, min: 0 },
  cantidadPedida: { type: Number, required: true, min: 1 },
  cantidadRecibida: { type: Number, default: 0, min: 0 },
  costoUnitario: { type: Number, required: true, min: 0 },
  subtotal: { type: Number, required: true, min: 0 }
});

const PagoProveedorSchema = new mongoose.Schema({
  fecha: { type: Date, default: Date.now },
  monto: { type: Number, required: true, min: 0.01 },
  metodo: { type: String, enum: ['transferencia', 'efectivo', 'deposito', 'tarjeta'], default: 'transferencia' },
  referencia: { type: String, default: '' },
  nota: { type: String, default: '' }
});

const OrdenCompraSchema = new mongoose.Schema({
  folio: { type: String, unique: true },
  proveedorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Proveedor', required: true },
  gruposIncluidos: [{ type: String }],
  estatus: {
    type: String,
    enum: ['borrador', 'enviado', 'en_produccion', 'en_camino', 'recibido_parcial', 'recibido', 'cancelado'],
    default: 'borrador'
  },
  fechaPedido: { type: Date, default: Date.now },
  fechaPromesaEntrega: { type: Date },
  fechaGraduacionMasProxima: { type: Date },
  items: [ItemOrdenSchema],
  totalOrden: { type: Number, default: 0 },
  pagos: [PagoProveedorSchema],
  totalPagado: { type: Number, default: 0 },
  saldoPendiente: { type: Number, default: 0 },
  notas: { type: String, default: '' }
}, { timestamps: true });

OrdenCompraSchema.pre('save', function () {
  this.items.forEach(item => {
    item.subtotal = Number((Number(item.cantidadPedida || 0) * Number(item.costoUnitario || 0)).toFixed(2));
  });
  this.totalOrden = Number(this.items.reduce((acc, it) => acc + (Number(it.subtotal) || 0), 0).toFixed(2));
  this.totalPagado = Number(this.pagos.reduce((acc, p) => acc + (Number(p.monto) || 0), 0).toFixed(2));
  this.saldoPendiente = Number(Math.max(0, this.totalOrden - this.totalPagado).toFixed(2));
  });

const OrdenCompra = cargarModelo(['./models/OrdenCompra', './models/ordenCompra']) || mongoose.model('OrdenCompra', OrdenCompraSchema);

const requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    res.setHeader('WWW-Authenticate', 'Basic realm="Panel de Administrador"');
    return res.status(401).send('Acceso denegado: se requieren credenciales');
  }

  const authData = Buffer.from(authHeader.split(' ')[1], 'base64').toString().split(':');
  const usuario = authData[0];
  const password = authData.slice(1).join(':');

  const adminUser = process.env.ADMIN_USER || 'admin';
  const adminPass = process.env.ADMIN_PASS;

  if (usuario === adminUser && password === adminPass) {
    req.usuarioSesion = { usuario: adminUser, rol: 'admin', nombre: 'Harold' };
    return next();
  }

  try {
    if (mongoose.connection.readyState !== 1) {
      await new Promise((resolve) => {
        if (mongoose.connection.readyState === 1) return resolve();
        mongoose.connection.once('connected', resolve);
        setTimeout(resolve, 3000);
      });
    }

    if (Usuario && bcrypt) {
      const usuarioBD = await Usuario.findOne({ 
        usuario: (usuario || '').trim().toLowerCase(), 
        activo: true 
      }).lean();

      if (usuarioBD && usuarioBD.password) {
        const passwordCorrecta = await bcrypt.compare(password, usuarioBD.password);
        if (passwordCorrecta) {
          req.usuarioSesion = {
            id: usuarioBD._id,
            usuario: usuarioBD.usuario,
            nombre: usuarioBD.nombre,
            rol: usuarioBD.rol || 'staff'
          };
          return next();
        }
      }
    }
  } catch (errAuth) {
    console.error('Error al validar credenciales en base de datos:', errAuth.message);
  }

  res.setHeader('WWW-Authenticate', 'Basic realm="Panel de Administrador"');
  return res.status(401).send('Acceso denegado: usuario o contraseña incorrectos');
};

const requireAdmin = (req, res, next) => {
  if (req.usuarioSesion && req.usuarioSesion.rol === 'admin') {
    return next();
  }
  return res.status(403).json({ ok: false, error: 'Acceso no autorizado: requiere permisos de Administrador' });
};

global.datosCompartidos = {
  alumnos: [],
  saldos: [],
  pagos: [],
  grupos: [],
  egresos: []
};

function normalizarNombreServidor(txt) {
  return String(txt || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

async function sanearPagosAnonimosEnBD() {
  if (mongoose.connection.readyState !== 1) return;
  try {
    const pagosAnonimos = await Pago.find({
      $or: [
        { alumno: 'Alumno' },
        { alumno: '' },
        { alumno: null }
      ]
    });

    if (pagosAnonimos.length === 0) return;

    for (const p of pagosAnonimos) {
      let nombreReal = '';

      if (p.notas && p.notas.includes('Alumno:')) {
        const match = p.notas.match(/Alumno:\s*([^|]+)/i);
        if (match && match[1] && match[1].trim().toLowerCase() !== 'alumno') {
          nombreReal = match[1].trim();
        }
      }

      if (!nombreReal && p.cuenta) {
        const cta = await Cuenta.findOne({
          $or: [
            ...(mongoose.Types.ObjectId.isValid(p.cuenta) ? [{ _id: new mongoose.Types.ObjectId(p.cuenta) }] : []),
            { id: String(p.cuenta) }
          ]
        }).lean();
        if (cta && cta.alumno && cta.alumno.toLowerCase() !== 'alumno') {
          nombreReal = cta.alumno.trim();
        }
      }

      if (!nombreReal && p.cliente) {
        const cli = await Cliente.findOne({
          $or: [
            ...(mongoose.Types.ObjectId.isValid(p.cliente) ? [{ _id: new mongoose.Types.ObjectId(p.cliente) }] : []),
            { id: String(p.cliente) }
          ]
        }).lean();
        if (cli && cli.nombre && cli.nombre.toLowerCase() !== 'alumno') {
          nombreReal = cli.nombre.trim();
        }
      }

      if (!nombreReal && p.monto) {
        const ctaMonto = await Cuenta.findOne({ pagos: Number(p.monto) }).lean();
        if (ctaMonto && ctaMonto.alumno && ctaMonto.alumno.toLowerCase() !== 'alumno') {
          nombreReal = ctaMonto.alumno.trim();
        }
      }

      if (nombreReal) {
        p.alumno = nombreReal;
        await p.save();
      }
    }
  } catch (errSanear) {
    console.warn('⚠️ Aviso en saneamiento de pagos:', errSanear.message);
  }
}

async function sincronizarMemoriaDesdeBD() {
  if (mongoose.connection.readyState !== 1) return;
  try {
    await sanearPagosAnonimosEnBD();

    const gruposTodosBD = await Grupo.find().sort({ createdAt: 1 }).lean();
    const gruposBD = gruposTodosBD.filter(g => g.activo !== false);
    const idsGruposArchivados = new Set(gruposTodosBD.filter(g => g.activo === false).map(g => String(g._id)));
    const nombresGruposArchivados = new Set(gruposTodosBD.filter(g => g.activo === false).map(g => String(g.nombre || '').trim().toLowerCase()).filter(Boolean));
    const esDeGrupoArchivado = (doc) => {
      if (!doc) return false;
      if (doc.grupoId && idsGruposArchivados.has(String(doc.grupoId))) return true;
      const gNom = String(doc.grupoNombre || doc.escuela || '').trim().toLowerCase();
      if (gNom && nombresGruposArchivados.has(gNom)) return true;
      return false;
    };

    const clientesBD = (await Cliente.find().lean()).filter(c => !esDeGrupoArchivado(c));
    const cuentasBD = (await Cuenta.find().lean()).filter(c => !esDeGrupoArchivado(c));
    const idsCuentasActivas = new Set(cuentasBD.map(c => String(c._id)));
    const idsStrCuentasActivas = new Set(cuentasBD.map(c => String(c.id || '')).filter(Boolean));
    const nombresAlumnosActivos = new Set(cuentasBD.map(c => String(c.alumno || '').trim().toLowerCase()).filter(Boolean));
    const pagosBD = (await Pago.find().sort({ fecha: -1, createdAt: -1 }).lean()).filter(p => {
      if (esDeGrupoArchivado(p)) return false;
      if (p.cuenta && !idsCuentasActivas.has(String(p.cuenta)) && !idsStrCuentasActivas.has(String(p.cuenta))) {
        const nomP = String(p.alumno || '').trim().toLowerCase();
        if (nomP && !nombresAlumnosActivos.has(nomP)) return false;
      }
      return true;
    });
    const egresosBD = (await Egreso.find().sort({ fecha: -1, createdAt: -1 }).lean()).filter(e => !esDeGrupoArchivado(e));

    global.datosCompartidos.grupos = gruposBD.map(g => ({
      _id: String(g._id),
      id: String(g._id),
      nombre: g.nombre,
      institucion: g.institucion || '',
      carrera: g.carrera || '',
      preciosPaquetes: g.preciosPaquetes || {},
      exclusiones: {
        sinCena: Boolean(g.exclusiones && g.exclusiones.sinCena),
        sinAfter: Boolean(g.exclusiones && g.exclusiones.sinAfter),
        sinCalenda: Boolean(g.exclusiones && g.exclusiones.sinCalenda)
      },
      prendasIncluidas: {
        camisa: !(g.prendasIncluidas && g.prendasIncluidas.camisa === false),
        bata: !(g.prendasIncluidas && g.prendasIncluidas.bata === false),
        playera: !(g.prendasIncluidas && g.prendasIncluidas.playera === false),
        casco: !(g.prendasIncluidas && g.prendasIncluidas.casco === false)
      }
    }));

    global.datosCompartidos.alumnos = clientesBD.map(c => ({
      _id: String(c._id),
      id: c.id ? String(c.id) : String(c._id),
      nombre: (c.nombre || '').trim(),
      email: c.email || '',
      telefono: c.telefono || '',
      universidad: c.universidad || '',
      facultad: c.facultad || '',
      escuela: c.facultad || c.universidad || c.escuela || '',
      generacion: c.generacion || '',
      grupoId: c.grupoId ? String(c.grupoId) : null,
      grupoNombre: c.grupoNombre || ''
    }));

    global.datosCompartidos.saldos = cuentasBD.map(cta => {
      const montoTotal = Number(cta.monto) || 0;
      const pagosArr = Array.isArray(cta.pagos) && cta.pagos.length === 10 ? cta.pagos : [0,0,0,0,0,0,0,0,0,0];
      const pagado = pagosArr.reduce((acc, val) => acc + (Number(val) || 0), 0);
      const saldoFinal = Math.max(0, montoTotal - pagado);

      return {
        id: cta.id || String(cta._id),
        _id: String(cta._id),
        cliente: cta.cliente ? String(cta.cliente) : '',
        alumno: (cta.alumno || '').trim(),
        paquete: cta.paquete,
        colorMarco: cta.colorMarco || '',
        observaciones: cta.observaciones || '',
        monto: montoTotal,
        saldo: saldoFinal,
        saldoPendiente: saldoFinal,
        pagos: pagosArr,
        entregas: cta.entregas || {},
        eleccionEspecial: cta.eleccionEspecial || '',
        cargoExtraRegalia: Number(cta.cargoExtraRegalia) || 0,
        generacion: cta.generacion || '',
        especialidadEscultura: cta.especialidadEscultura || '',
        modeloAnillo: cta.modeloAnillo || '',
        obsequioCalenda: cta.obsequioCalenda || '',
        tipoPanoramica: cta.tipoPanoramica || '',
        tipoPrenda: cta.tipoPrenda || 'Camisa Personalizada',
        incluyePlayera: Boolean(cta.incluyePlayera),
        tallaPlayera: cta.tallaPlayera || '',
        incluyeCasco: Boolean(cta.incluyeCasco),
        incluyeCamisa: cta.incluyeCamisa !== undefined ? Boolean(cta.incluyeCamisa) : Boolean(cta.tallaCamisa && cta.tallaCamisa !== '-'),
        modeloAgradecimiento: cta.modeloAgradecimiento || '',
        textoAgradecimientoPersonalizado: cta.textoAgradecimientoPersonalizado || '',
        dirigidoAgradecimiento: cta.dirigidoAgradecimiento || '',
        extraModeloAgradecimiento: cta.extraModeloAgradecimiento || '',
        extraTextoAgradecimientoPersonalizado: cta.extraTextoAgradecimientoPersonalizado || '',
        extraDirigidoAgradecimiento: cta.extraDirigidoAgradecimiento || '',
        extraMarcoAgradecimiento: cta.extraMarcoAgradecimiento || '',
        extraColorMarcoAgradecimiento: cta.extraColorMarcoAgradecimiento || '',
        extraMarcoDiploma: cta.extraMarcoDiploma || '',
        extraColorMarcoDiploma: cta.extraColorMarcoDiploma || '',
        tallaCamisa: cta.tallaCamisa || '',
        incluyeBata: Boolean(cta.incluyeBata),
        tallaBata: cta.tallaBata || '',
        incluyePlayera: Boolean(cta.incluyePlayera),
        tallaPlayera: cta.tallaPlayera || '',
        incluyeCasco: Boolean(cta.incluyeCasco),
        tallaCasco: cta.tallaCasco || '',
        extraFotoAgradecimiento: Boolean(cta.extraFotoAgradecimiento),
        precioFotoAgradecimiento: Number(cta.precioFotoAgradecimiento) || 0,
        extraDiplomaMarco: Boolean(cta.extraDiplomaMarco),
        precioDiplomaMarco: Number(cta.precioDiplomaMarco) || 0,
        tallaAnillo: cta.tallaAnillo || '',
        rolGrupo: cta.rolGrupo || "regular",
        esContadoEfectivo: Boolean(cta.esContadoEfectivo),
        grupoId: cta.grupoId ? String(cta.grupoId) : null,
        grupoNombre: cta.grupoNombre || ''
      };
    });

    global.datosCompartidos.pagos = pagosBD.map((p, idx) => {
      let nom = (p.alumno || '').trim();
      if (!nom || nom.toLowerCase() === 'alumno') {
        if (p.cuenta) {
          const cta = cuentasBD.find(c => String(c._id) === String(p.cuenta) || String(c.id) === String(p.cuenta));
          if (cta && cta.alumno && cta.alumno.toLowerCase() !== 'alumno') nom = cta.alumno.trim();
        }
        if ((!nom || nom.toLowerCase() === 'alumno') && p.cliente) {
          const cli = clientesBD.find(c => String(c.id) === String(p.cliente) || String(c._id) === String(p.cliente));
          if (cli && cli.nombre && cli.nombre.toLowerCase() !== 'alumno') nom = cli.nombre.trim();
        }
      }
      if (!nom) nom = 'Alumno';

      return {
        _id: String(p._id),
        id: p.id || String(p._id) || `PAG-${String(idx + 1).padStart(3, '0')}`,
        folio: p.id || String(p._id) || `PAG-${String(idx + 1).padStart(3, '0')}`,
        cuentaId: p.cuenta ? String(p.cuenta) : '',
        alumnoId: p.cliente ? String(p.cliente) : '',
        alumno: nom,
        nombreAlumno: nom,
        concepto: p.concepto || 'Abono de Graduación',
        monto: Number(p.monto) || 0,
        montoAbonado: Number(p.monto) || 0,
        fecha: p.fecha ? new Date(p.fecha).toISOString().split('T')[0] : new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()),
        metodo: p.metodoPago || p.metodo || 'Efectivo',
        estado: 'Completado',
        grupoId: p.grupoId ? String(p.grupoId) : null,
        notas: p.notas || ''
      };
    });

    global.datosCompartidos.egresos = egresosBD.map(e => ({
      _id: String(e._id),
      id: String(e._id),
      concepto: e.concepto || '',
      monto: Number(e.monto) || 0,
      categoria: e.categoria || 'Operativo',
      fecha: e.fecha ? new Date(e.fecha).toISOString().split('T')[0] : new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()),
      grupoId: e.grupoId ? String(e.grupoId) : null,
      grupoNombre: e.grupoNombre || '',
      notas: e.notas || ''
    }));
  } catch (err) {
    console.error('⚠️ Error al sincronizar desde MongoDB:', err.message);
  }
}

const mongoUri = process.env.MONGODB_URI || process.env.MONGOOSE_URI;
if (mongoUri) {
  mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 })
    .then(async () => {
      console.log('✅ Conectado exitosamente a MongoDB Atlas');
      await sincronizarMemoriaDesdeBD();
    })
    .catch((err) => console.error('❌ Error de conexión a MongoDB:', err.message));
}

app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.get('/api/datos', async (req, res) => {
  if (mongoose.connection.readyState === 1) {
    await sincronizarMemoriaDesdeBD();
  }
  res.json(global.datosCompartidos);
});

// SINCRONIZAR BORRADOS DE SALDOS Y EGRESOS EN ATLAS
app.use('/api/datos', async (req, res, next) => {
  if (req.method === 'POST' && req.body && typeof req.body === 'object') {
    try {
      if (Array.isArray(req.body.saldos)) {
        if (req.body.saldos.length === 0) {
          await Cuenta.deleteMany({});
          if (typeof OrdenCompra !== 'undefined') {
            await OrdenCompra.deleteMany({
              estatus: { $in: ['borrador', 'pendiente'] }, $or: [{ totalPagado: { $exists: false } }, { totalPagado: { $lte: 0 } }]
            });
          }
        } else {
          const idsVivos = new Set(req.body.saldos.map((s) => String(s.id || s._id || '')).filter(Boolean));
          const nombresVivos = new Set(req.body.saldos.map((s) => String(s.alumno || '').trim().toLowerCase()).filter(Boolean));
          const todasCtas = await Cuenta.find({}, { _id: 1, alumno: 1, grupoId: 1, grupoNombre: 1 }).lean();
          const ctasABorrar = todasCtas
            .filter((c) => !idsVivos.has(String(c._id)) && !nombresVivos.has(String(c.alumno || '').trim().toLowerCase()));
          const idsBorrar = ctasABorrar.map((c) => c._id);
          if (idsBorrar.length > 0) {
            await Cuenta.deleteMany({ _id: { $in: idsBorrar } });
            await limpiarOrdenesSiGrupoVacio();
            if (typeof OrdenCompra !== 'undefined') {
              const gruposAfectados = new Set(
                ctasABorrar.map((c) => String(c.grupoNombre || '').trim()).filter(Boolean)
              );
              for (const gNom of gruposAfectados) {
                const escG = gNom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const restantes = await Cuenta.countDocuments({ grupoNombre: new RegExp('^' + escG + '$', 'i') });
                if (restantes === 0) {
                  await OrdenCompra.deleteMany({
                    gruposIncluidos: { $size: 1, $elemMatch: { $regex: new RegExp('^' + escG + '$', 'i') } },
                    estatus: { $in: ['borrador', 'pendiente'] }, $or: [{ totalPagado: { $exists: false } }, { totalPagado: { $lte: 0 } }]
                  });
                }
              }
            }
          }
        }
      }
      if (Array.isArray(req.body.egresos)) {
        if (req.body.egresos.length === 0) {
          await Egreso.deleteMany({});
        } else {
          const idsEgVivos = new Set(req.body.egresos.map((e) => String(e.id || e._id || '')).filter(Boolean));
          const clavesEgVivas = new Set(req.body.egresos.map((e) => String(e.concepto || '').trim().toLowerCase() + '|' + (Number(e.monto) || 0)));
          const todosEg = await Egreso.find({}, { _id: 1, concepto: 1, monto: 1 }).lean();
          const idsEgBorrar = todosEg
            .filter((e) => !idsEgVivos.has(String(e._id)) && !clavesEgVivas.has(String(e.concepto || '').trim().toLowerCase() + '|' + (Number(e.monto) || 0)))
            .map((e) => e._id);
          if (idsEgBorrar.length > 0) {
            await Egreso.deleteMany({ _id: { $in: idsEgBorrar } });
          }
        }
      }
    } catch (errSyncDel) {
      console.error('Error sincronizando borrados en /api/datos:', errSyncDel.message);
    }
  }
  next();
});

app.post('/api/datos', async (req, res) => {
  try {
    const { alumnos, saldos, grupos } = req.body;

    if (Array.isArray(grupos)) {
      global.datosCompartidos.grupos = grupos;
    }

    if (Array.isArray(alumnos)) {
      if (mongoose.connection.readyState === 1) {
        for (const a of alumnos) {
          if (!a || !a.id) continue;
          await Cliente.findOneAndUpdate(
            { id: String(a.id) },
            {
              id: String(a.id),
              nombre: (a.nombre || '').trim(),
              email: a.email || '',
              telefono: a.telefono,
              universidad: a.universidad,
              facultad: a.facultad || a.escuela,
              escuela: a.escuela || a.facultad,
              generacion: a.generacion !== undefined ? String(a.generacion || '').trim() : '',
              grupoId: a.grupoId || null,
              grupoNombre: a.grupoNombre || ''
            },
            { upsert: true, new: true }
          );
        }
      } else {
        global.datosCompartidos.alumnos = alumnos;
      }
    }

    if (Array.isArray(saldos)) {
      for (const sVal of saldos) {
        if (!sVal || !sVal.alumno) continue;
        const mVal = Number(sVal.monto) || 0;
        const pVal = Array.isArray(sVal.pagos) ? sVal.pagos.reduce((a, b) => a + (Number(b) || 0), 0) : 0;
        if (mVal < 0 || pVal > mVal + 0.01) {
          return res.status(400).json({
            ok: false,
            error: "Monto inválido en " + sVal.alumno + ": el total abonado ($" + pVal + ") no puede superar el monto total ($" + mVal + ")."
          });
        }
      }
      const nombresVistos = new Set();
      for (const s of saldos) {
        if (!s || !s.alumno) continue;
        const norm = normalizarNombreServidor(s.alumno);
        if (nombresVistos.has(norm)) {
          return res.status(400).json({
            ok: false,
            error: `El alumno "${s.alumno.trim()}" ya tiene un saldo registrado. Edita su cuenta existente en lugar de duplicarla.`
          });
        }
        nombresVistos.add(norm);
      }

      if (mongoose.connection.readyState === 1) {
        const todasCuentasBD = await Cuenta.find({}).lean();

        for (const s of saldos) {
          if (!s) continue;
          const normAlumno = normalizarNombreServidor(s.alumno);
          const cuentaExistente = todasCuentasBD.find(c =>
            (s._id && String(c._id) === String(s._id)) ||
            (s.id && String(c.id) === String(s.id)) ||
            normalizarNombreServidor(c.alumno) === normAlumno
          );

          let pagosArr = Array.isArray(s.pagos) ? [...s.pagos] : [0,0,0,0,0,0,0,0,0,0];
          const montoTotal = Number(s.monto) || (cuentaExistente ? cuentaExistente.monto : 0);
          const pagado = pagosArr.reduce((acc, val) => acc + (Number(val) || 0), 0);
          const saldoFinal = Math.max(0, montoTotal - pagado);

          const filtroCuenta = cuentaExistente 
            ? { _id: cuentaExistente._id } 
            : { $or: [{ id: s.id }, { alumno: (s.alumno || '').trim() }] };

          const esBasicGuardar = /l[ií]nea\s*basic/i.test(String(s.paquete || ''));
          const cuentaGuardada = await Cuenta.findOneAndUpdate(
            filtroCuenta,
            {
              id: s.id || (cuentaExistente ? cuentaExistente.id : 'CTA-' + Date.now()),
              cliente: s.cliente || (cuentaExistente ? cuentaExistente.cliente : '1001'),
              alumno: (s.alumno || '').trim(),
              paquete: s.paquete,
              colorMarco: s.colorMarco !== undefined ? s.colorMarco : (cuentaExistente ? cuentaExistente.colorMarco : ''),
              observaciones: s.observaciones !== undefined ? s.observaciones : (cuentaExistente ? cuentaExistente.observaciones : ''),
              monto: montoTotal,
              saldo: saldoFinal,
              pagos: pagosArr,
              entregas: s.entregas || {},
              eleccionEspecial: esBasicGuardar ? '' : (s.eleccionEspecial !== undefined ? s.eleccionEspecial : (cuentaExistente ? cuentaExistente.eleccionEspecial : '')),
              cargoExtraRegalia: esBasicGuardar ? 0 : (s.cargoExtraRegalia !== undefined ? Number(s.cargoExtraRegalia) : (cuentaExistente ? Number(cuentaExistente.cargoExtraRegalia || 0) : 0)),
              generacion: s.generacion !== undefined ? String(s.generacion || '').trim() : (cuentaExistente ? (cuentaExistente.generacion || '') : ''),
              especialidadEscultura: s.especialidadEscultura !== undefined ? String(s.especialidadEscultura || '').trim() : (cuentaExistente ? (cuentaExistente.especialidadEscultura || '') : ''),
              modeloAnillo: esBasicGuardar ? '' : (s.modeloAnillo !== undefined ? String(s.modeloAnillo || '').trim() : (cuentaExistente ? (cuentaExistente.modeloAnillo || '') : '')),
              obsequioCalenda: s.obsequioCalenda !== undefined ? String(s.obsequioCalenda || '').trim() : (cuentaExistente ? (cuentaExistente.obsequioCalenda || '') : ''),
              tipoPanoramica: s.tipoPanoramica !== undefined ? s.tipoPanoramica : (cuentaExistente ? cuentaExistente.tipoPanoramica : ''),
              tipoPrenda: esBasicGuardar ? '' : (s.tipoPrenda !== undefined ? s.tipoPrenda : (cuentaExistente ? (cuentaExistente.tipoPrenda || 'Camisa Personalizada') : 'Camisa Personalizada')),
              incluyeCamisa: esBasicGuardar ? false : (s.incluyeCamisa !== undefined ? Boolean(s.incluyeCamisa) : (cuentaExistente ? Boolean(cuentaExistente.incluyeCamisa) : Boolean(s.tallaCamisa))),
              tallaCamisa: esBasicGuardar ? '' : (s.tallaCamisa !== undefined ? s.tallaCamisa : (cuentaExistente ? cuentaExistente.tallaCamisa : '')),
              incluyeBata: esBasicGuardar ? false : (s.incluyeBata !== undefined ? Boolean(s.incluyeBata) : Boolean(cuentaExistente && cuentaExistente.incluyeBata)),
              tallaBata: esBasicGuardar ? '' : (s.tallaBata !== undefined ? s.tallaBata : (cuentaExistente ? (cuentaExistente.tallaBata || '') : '')),
              incluyePlayera: esBasicGuardar ? false : (s.incluyePlayera !== undefined ? Boolean(s.incluyePlayera) : Boolean(cuentaExistente && cuentaExistente.incluyePlayera)),
              tallaPlayera: esBasicGuardar ? '' : (s.tallaPlayera !== undefined ? s.tallaPlayera : (cuentaExistente ? (cuentaExistente.tallaPlayera || '') : '')),
              incluyeCasco: esBasicGuardar ? false : (s.incluyeCasco !== undefined ? Boolean(s.incluyeCasco) : Boolean(cuentaExistente && cuentaExistente.incluyeCasco)),
              tallaCasco: esBasicGuardar ? '' : (s.tallaCasco !== undefined ? s.tallaCasco : (cuentaExistente ? (cuentaExistente.tallaCasco || '') : '')),
              extraFotoAgradecimiento: s.extraFotoAgradecimiento !== undefined ? Boolean(s.extraFotoAgradecimiento) : Boolean(cuentaExistente && cuentaExistente.extraFotoAgradecimiento),
              precioFotoAgradecimiento: s.precioFotoAgradecimiento !== undefined ? (Number(s.precioFotoAgradecimiento) || 0) : (cuentaExistente ? (Number(cuentaExistente.precioFotoAgradecimiento) || 0) : 0),
              extraDiplomaMarco: s.extraDiplomaMarco !== undefined ? Boolean(s.extraDiplomaMarco) : Boolean(cuentaExistente && cuentaExistente.extraDiplomaMarco),
              modeloAgradecimiento: s.modeloAgradecimiento !== undefined ? String(s.modeloAgradecimiento || '').trim() : (cuentaExistente ? (cuentaExistente.modeloAgradecimiento || '') : ''),
              textoAgradecimientoPersonalizado: s.textoAgradecimientoPersonalizado !== undefined ? String(s.textoAgradecimientoPersonalizado || '').trim() : (cuentaExistente ? (cuentaExistente.textoAgradecimientoPersonalizado || '') : ''),
              dirigidoAgradecimiento: s.dirigidoAgradecimiento !== undefined ? String(s.dirigidoAgradecimiento || '').trim() : (cuentaExistente ? (cuentaExistente.dirigidoAgradecimiento || '') : ''),
              extraModeloAgradecimiento: s.extraModeloAgradecimiento !== undefined ? String(s.extraModeloAgradecimiento || '').trim() : (cuentaExistente ? (cuentaExistente.extraModeloAgradecimiento || '') : ''),
              extraTextoAgradecimientoPersonalizado: s.extraTextoAgradecimientoPersonalizado !== undefined ? String(s.extraTextoAgradecimientoPersonalizado || '').trim() : (cuentaExistente ? (cuentaExistente.extraTextoAgradecimientoPersonalizado || '') : ''),
              extraDirigidoAgradecimiento: s.extraDirigidoAgradecimiento !== undefined ? String(s.extraDirigidoAgradecimiento || '').trim() : (cuentaExistente ? (cuentaExistente.extraDirigidoAgradecimiento || '') : ''),
              extraMarcoAgradecimiento: s.extraMarcoAgradecimiento !== undefined ? String(s.extraMarcoAgradecimiento || '').trim() : (cuentaExistente ? (cuentaExistente.extraMarcoAgradecimiento || '') : ''),
              extraColorMarcoAgradecimiento: s.extraColorMarcoAgradecimiento !== undefined ? String(s.extraColorMarcoAgradecimiento || '').trim() : (cuentaExistente ? (cuentaExistente.extraColorMarcoAgradecimiento || '') : ''),
              extraMarcoDiploma: s.extraMarcoDiploma !== undefined ? String(s.extraMarcoDiploma || '').trim() : (cuentaExistente ? (cuentaExistente.extraMarcoDiploma || '') : ''),
              extraColorMarcoDiploma: s.extraColorMarcoDiploma !== undefined ? String(s.extraColorMarcoDiploma || '').trim() : (cuentaExistente ? (cuentaExistente.extraColorMarcoDiploma || '') : ''),
              precioDiplomaMarco: s.precioDiplomaMarco !== undefined ? (Number(s.precioDiplomaMarco) || 0) : (cuentaExistente ? (Number(cuentaExistente.precioDiplomaMarco) || 0) : 0),
              tallaAnillo: s.tallaAnillo !== undefined ? s.tallaAnillo : (cuentaExistente ? cuentaExistente.tallaAnillo : ''),
              rolGrupo: s.rolGrupo !== undefined ? String(s.rolGrupo || "regular").trim() : (cuentaExistente ? (cuentaExistente.rolGrupo || "regular") : "regular"),
              esContadoEfectivo: Boolean(s.esContadoEfectivo),
              pagada: saldoFinal <= 0,
              grupoId: s.grupoId || (cuentaExistente ? cuentaExistente.grupoId : null),
              grupoNombre: s.grupoNombre || (cuentaExistente ? cuentaExistente.grupoNombre : '')
            },
            { upsert: true, new: true }
          );

          const nombreAlumnoLimpio = (s.alumno || '').trim();
          if (nombreAlumnoLimpio && nombreAlumnoLimpio.toLowerCase() !== 'alumno') {
            for (let i = 0; i < 10; i++) {
              const montoCasilla = Number(pagosArr[i]) || 0;
              const conceptoCasilla = s.esContadoEfectivo ? 'Pago Contado Efectivo' : `Pago ${i + 1}`;
              const identificadorPagoManual = `PAG-${cuentaGuardada._id || cuentaGuardada.id}-C${i + 1}`;

              if (montoCasilla > 0) {
                await Pago.findOneAndUpdate(
                  { 
                    $or: [
                      { id: identificadorPagoManual },
                      { cuenta: cuentaGuardada._id, concepto: conceptoCasilla }
                    ]
                  },
                  {
                    $set: {
                      id: identificadorPagoManual,
                      cuenta: cuentaGuardada._id,
                      cliente: cuentaGuardada.cliente || '1001',
                      alumno: nombreAlumnoLimpio,
                      concepto: conceptoCasilla,
                      monto: montoCasilla,
                      metodoPago: s.esContadoEfectivo ? 'Efectivo (Contado)' : 'Efectivo / Transferencia (Admin)',
                      grupoId: cuentaGuardada.grupoId || null,
                      notas: `Abono registrado por Administrador | Alumno: ${nombreAlumnoLimpio}`
                    },
                    $setOnInsert: {
                      fecha: new Date()
                    }
                  },
                  { upsert: true, new: true }
                );
              } else {
                await Pago.deleteMany({
                  id: identificadorPagoManual
                });
              }
            }
          }
        }
      } else {
        global.datosCompartidos.saldos = saldos;
      }
    }

    res.json({ ok: true, mensaje: 'Datos sincronizados correctamente' });
  } catch (error) {
    console.error('Error al persistir en /api/datos:', error.message);
    res.json({ ok: true, mensaje: 'Guardado en memoria de respaldo' });
  }
});

app.get('/api/egresos', requireAuth, async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const egresos = await Egreso.find().sort({ fecha: -1, createdAt: -1 }).lean();
      res.json({ ok: true, egresos });
    } else {
      res.json({ ok: true, egresos: global.datosCompartidos.egresos || [] });
    }
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/egresos', requireAuth, async (req, res) => {
  try {
    const { concepto, monto, categoria, fecha, grupoId, grupoNombre, notas } = req.body;
    if (!concepto || !monto) {
      return res.status(400).json({ ok: false, error: 'Concepto y monto son obligatorios.' });
    }

    if (mongoose.connection.readyState === 1) {
      const nuevoEgreso = new Egreso({
        concepto: concepto.trim(),
        monto: Number(monto) || 0,
        categoria: categoria || 'Operativo',
        fecha: fecha ? new Date(fecha) : new Date(),
        grupoId: grupoId || null,
        grupoNombre: grupoNombre || '',
        notas: notas || ''
      });
      await nuevoEgreso.save();
      await sincronizarMemoriaDesdeBD();
      res.json({ ok: true, egreso: nuevoEgreso });
    } else {
      const egLocal = {
        _id: 'EGR-' + Date.now(),
        id: 'EGR-' + Date.now(),
        concepto: concepto.trim(),
        monto: Number(monto) || 0,
        categoria: categoria || 'Operativo',
        fecha: fecha || new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()),
        grupoId: grupoId || null,
        grupoNombre: grupoNombre || '',
        notas: notas || ''
      };
      global.datosCompartidos.egresos.push(egLocal);
      res.json({ ok: true, egreso: egLocal });
    }
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/egresos/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(id)) {
      await Egreso.findByIdAndDelete(id);
      await sincronizarMemoriaDesdeBD();
    } else {
      global.datosCompartidos.egresos = global.datosCompartidos.egresos.filter(e => String(e._id || e.id) !== String(id));
    }
    res.json({ ok: true, mensaje: 'Egreso eliminado' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/historial-pagos-alumno/:nombreAlumno', requireAuth, requireAdmin, async (req, res) => {
  try {
    const nombre = decodeURIComponent(req.params.nombreAlumno || '').trim();
    if (!nombre) {
      return res.status(400).json({ ok: false, error: 'Nombre de alumno no especificado' });
    }

    const reg = new RegExp(`^${nombre}$`, 'i');

    if (mongoose.connection.readyState === 1) {
      await Pago.deleteMany({ alumno: reg });

      const cta = await Cuenta.findOne({ alumno: reg });
      if (cta) {
        cta.pagos = [0,0,0,0,0,0,0,0,0,0];
        cta.saldo = Number(cta.monto) || 0;
        cta.pagada = false;
        await cta.save();
      }
      await sincronizarMemoriaDesdeBD();
    } else {
      global.datosCompartidos.pagos = global.datosCompartidos.pagos.filter(p => !reg.test((p.alumno || '').trim()));
      const s = global.datosCompartidos.saldos.find(s => reg.test((s.alumno || '').trim()));
      if (s) {
        s.pagos = [0,0,0,0,0,0,0,0,0,0];
        s.saldo = Number(s.monto) || 0;
        s.saldoPendiente = s.saldo;
      }
    }

    res.json({ ok: true, mensaje: `Historial de pagos de "${nombre}" eliminado permanentemente.` });
  } catch (err) {
    console.error('Error al borrar historial de alumno:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/historial-pagos-vaciar-todo', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      await Pago.deleteMany({});
      await Cuenta.updateMany({}, {
        $set: {
          pagos: [0,0,0,0,0,0,0,0,0,0],
          pagada: false
        }
      });
      const cuentas = await Cuenta.find({});
      for (const c of cuentas) {
        c.saldo = Number(c.monto) || 0;
        await c.save();
      }
      await sincronizarMemoriaDesdeBD();
    }
    global.datosCompartidos.pagos = [];
    global.datosCompartidos.saldos.forEach(s => {
      s.pagos = [0,0,0,0,0,0,0,0,0,0];
      s.saldo = Number(s.monto) || 0;
      s.saldoPendiente = s.saldo;
    });
    res.json({ ok: true, mensaje: 'Historial de pagos vaciado por completo' });
  } catch (err) {
    console.error('Error vaciando historial de pagos:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

const bitacoraBajaSchema = new mongoose.Schema({
  tipo: { type: String, default: 'alumno_o_saldo' },
  alumno: { type: String, default: '' },
  grupoNombre: { type: String, default: '' },
  paquete: { type: String, default: '' },
  montoTotal: { type: Number, default: 0 },
  totalAbonado: { type: Number, default: 0 },
  motivo: { type: String, required: true },
  usuarioEjecutor: { type: String, default: 'admin' },
  respaldoRegistro: { type: mongoose.Schema.Types.Mixed, default: null },
  createdAt: { type: Date, default: Date.now }
});
const BitacoraBaja = mongoose.models.BitacoraBaja || mongoose.model('BitacoraBaja', bitacoraBajaSchema);

app.post('/api/bitacora-bajas', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { tipo, alumno, grupoNombre, paquete, montoTotal, totalAbonado, motivo, respaldoRegistro } = req.body || {};
    if (!motivo || String(motivo).trim().length < 4) {
      return res.status(400).json({ ok: false, error: 'El motivo de baja es obligatorio (mínimo 4 caracteres).' });
    }
    const doc = await BitacoraBaja.create({
      tipo: String(tipo || 'alumno'),
      alumno: String(alumno || ''),
      grupoNombre: String(grupoNombre || ''),
      paquete: String(paquete || ''),
      montoTotal: Number(montoTotal) || 0,
      totalAbonado: Number(totalAbonado) || 0,
      motivo: String(motivo).trim(),
      usuarioEjecutor: (req.usuarioAuth && (req.usuarioAuth.usuario || req.usuarioAuth.nombre)) || 'admin',
      respaldoRegistro: respaldoRegistro || null
    });
    res.json({ ok: true, registro: doc });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/bitacora-bajas', requireAuth, requireAdmin, async (req, res) => {
  try {
    const historial = await BitacoraBaja.find({}).sort({ createdAt: -1 }).limit(200).lean();
    res.json({ ok: true, historial });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

if (typeof mongoose !== 'undefined' && mongoose.connection) {
  mongoose.connection.once('open', () => {
    setTimeout(() => limpiarOrdenesSiGrupoVacio(), 2500);
  });
}

async function limpiarOrdenesSiGrupoVacio() {
  try {
    if (typeof OrdenCompra === "undefined" || mongoose.connection.readyState !== 1) return;
    const todosGrupos = await Grupo.find({}).lean();
    for (const g of todosGrupos) {
      const nom = String(g.nombre || "").trim();
      const gid = String(g._id || "").trim();
      if (!nom && !gid) continue;
      const escG = nom.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regG = escG ? new RegExp("^\\s*" + escG + "\\s*$", "i") : null;
      const orCtas = [];
      if (gid) { orCtas.push({ grupoId: gid }); orCtas.push({ grupoId: g._id }); }
      if (regG) { orCtas.push({ grupoNombre: regG }); orCtas.push({ escuela: regG }); }
      const restantes = await Cuenta.countDocuments({ $or: orCtas });
      if (restantes === 0) {
        const todasOrdenes = await OrdenCompra.find({
          estatus: { $in: ["borrador", "pendiente"] },
          $or: [{ totalPagado: { $exists: false } }, { totalPagado: { $lte: 0 } }]
        }).lean();
        const idsBorrar = todasOrdenes
          .filter((o) => {
            const arr = Array.isArray(o.gruposIncluidos) ? o.gruposIncluidos : [];
            if (arr.length !== 1) return false;
            const tag = String(arr[0] || "").trim();
            return (nom && tag.toLowerCase() === nom.toLowerCase()) || (gid && tag === gid);
          })
          .map((o) => o._id);
        if (idsBorrar.length > 0) {
          await OrdenCompra.deleteMany({ _id: { $in: idsBorrar } });
          console.log("🧹 Órdenes borrador sin pago eliminadas por grupo vacío (" + nom + "):", idsBorrar.length);
        }
      }
    }
  } catch (e) {
    console.error("Error en limpiarOrdenesSiGrupoVacio:", e.message);
  }
}

app.delete('/api/saldos/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1) {
      const orFiltro = [{ id: id }];
      if (mongoose.Types.ObjectId.isValid(id)) {
        orFiltro.push({ _id: new mongoose.Types.ObjectId(id) });
      }
      const ctasDel = await Cuenta.find({ $or: orFiltro }).lean();
      await Cuenta.deleteMany({ $or: orFiltro });
      await limpiarOrdenesSiGrupoVacio(ctasDel.map(c => c.grupoId), ctasDel.map(c => c.grupoNombre));
      for (const cDel of ctasDel) {
        const filtrosPago = [{ cuenta: String(cDel._id) }];
        if (cDel.id) filtrosPago.push({ cuenta: String(cDel.id) });
        if (cDel.cliente) filtrosPago.push({ cliente: String(cDel.cliente) });
        if (cDel.alumno && String(cDel.alumno).trim()) {
          const esc = String(cDel.alumno).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          filtrosPago.push({ alumno: new RegExp('^' + esc + '$', 'i') });
        }
        await Pago.deleteMany({ $or: filtrosPago });
        const filtrosCli = [];
        if (cDel.cliente && mongoose.Types.ObjectId.isValid(String(cDel.cliente))) {
          filtrosCli.push({ _id: new mongoose.Types.ObjectId(String(cDel.cliente)) });
        }
        if (cDel.cliente) filtrosCli.push({ id: String(cDel.cliente) });
        if (cDel.alumno && String(cDel.alumno).trim()) {
          const escCli = String(cDel.alumno).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          filtrosCli.push({ nombre: new RegExp("^" + escCli + "$", "i") });
        }
        if (filtrosCli.length > 0) {
          const orCtas = [];
          if (cDel.cliente) orCtas.push({ cliente: String(cDel.cliente) });
          if (cDel.alumno && String(cDel.alumno).trim()) {
            const escA = String(cDel.alumno).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            orCtas.push({ alumno: new RegExp("^" + escA + "$", "i") });
          }
          const otrasCtas = orCtas.length > 0 ? await Cuenta.countDocuments({ $or: orCtas }) : 0;
          if (otrasCtas === 0) {
            await Cliente.deleteMany({ $or: filtrosCli });
          }
        }
      }
      await sincronizarMemoriaDesdeBD();
    } else {
      global.datosCompartidos.saldos = global.datosCompartidos.saldos.filter(s => String(s.id || s._id) !== String(id));
    }
    res.json({ ok: true, mensaje: 'Saldo eliminado permanentemente' });
  } catch (err) {
    console.error('Error eliminando saldo:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/alumnos/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1) {
      const orFiltro = [{ id: String(id) }];
      if (mongoose.Types.ObjectId.isValid(id)) {
        orFiltro.push({ _id: new mongoose.Types.ObjectId(id) });
      }
      const clisDel = await Cliente.find({ $or: orFiltro }).lean();
      await Cliente.deleteMany({ $or: orFiltro });
      for (const cliDel of clisDel) {
        const filtrosCta = [];
        if (cliDel.id) filtrosCta.push({ cliente: String(cliDel.id) });
        filtrosCta.push({ cliente: String(cliDel._id) });
        if (cliDel.nombre && String(cliDel.nombre).trim()) {
          const esc = String(cliDel.nombre).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          filtrosCta.push({ alumno: new RegExp('^' + esc + '$', 'i') });
        }
        const ctasCli = await Cuenta.find({ $or: filtrosCta }).lean();
        await Cuenta.deleteMany({ $or: filtrosCta });
        await limpiarOrdenesSiGrupoVacio([cliDel.grupoId, ...ctasCli.map(c => c.grupoId)], [cliDel.grupoNombre, ...ctasCli.map(c => c.grupoNombre)]);
        const filtrosPago = [];
        if (cliDel.id) filtrosPago.push({ cliente: String(cliDel.id) });
        filtrosPago.push({ cliente: String(cliDel._id) });
        if (cliDel.nombre && String(cliDel.nombre).trim()) {
          const esc = String(cliDel.nombre).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          filtrosPago.push({ alumno: new RegExp('^' + esc + '$', 'i') });
        }
        for (const cc of ctasCli) {
          filtrosPago.push({ cuenta: String(cc._id) });
          if (cc.id) filtrosPago.push({ cuenta: String(cc.id) });
        }
        await Pago.deleteMany({ $or: filtrosPago });
        const filtrosCli = [];
        if (cDel.cliente && mongoose.Types.ObjectId.isValid(String(cDel.cliente))) {
          filtrosCli.push({ _id: new mongoose.Types.ObjectId(String(cDel.cliente)) });
        }
        if (cDel.cliente) filtrosCli.push({ id: String(cDel.cliente) });
        if (cDel.alumno && String(cDel.alumno).trim()) {
          const escCli = String(cDel.alumno).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          filtrosCli.push({ nombre: new RegExp("^" + escCli + "$", "i") });
        }
        if (filtrosCli.length > 0) {
          const orCtas = [];
          if (cDel.cliente) orCtas.push({ cliente: String(cDel.cliente) });
          if (cDel.alumno && String(cDel.alumno).trim()) {
            const escA = String(cDel.alumno).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            orCtas.push({ alumno: new RegExp("^" + escA + "$", "i") });
          }
          const otrasCtas = orCtas.length > 0 ? await Cuenta.countDocuments({ $or: orCtas }) : 0;
          if (otrasCtas === 0) {
            await Cliente.deleteMany({ $or: filtrosCli });
          }
        }
      }
      await sincronizarMemoriaDesdeBD();
    } else {
      global.datosCompartidos.alumnos = global.datosCompartidos.alumnos.filter(a => String(a.id || a._id) !== String(id));
    }
    res.json({ ok: true, mensaje: 'Alumno eliminado permanentemente' });
  } catch (err) {
    console.error('Error eliminando alumno:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/historial-pagos/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1) {
      const orFiltro = [{ id: id }];
      if (mongoose.Types.ObjectId.isValid(id)) {
        orFiltro.push({ _id: new mongoose.Types.ObjectId(id) });
      }

      const pagoABorrar = await Pago.findOne({ $or: orFiltro }).lean();
      await Pago.deleteMany({ $or: orFiltro });

      if (pagoABorrar && pagoABorrar.alumno) {
        const pagosRestantes = await Pago.find({ 
          alumno: new RegExp(`^${pagoABorrar.alumno.trim()}$`, 'i') 
        }).sort({ fecha: 1 }).lean();

        const nuevosAbonos = [0,0,0,0,0,0,0,0,0,0];
        pagosRestantes.slice(0, 10).forEach((p, i) => {
          nuevosAbonos[i] = Number(p.monto) || 0;
        });

        const totalPagado = nuevosAbonos.reduce((a, b) => a + b, 0);
        const cuentaObj = await Cuenta.findOne({ alumno: new RegExp(`^${pagoABorrar.alumno.trim()}$`, 'i') });
        if (cuentaObj) {
          const montoTotal = Number(cuentaObj.monto) || 0;
          const saldoFinal = Math.max(0, montoTotal - totalPagado);
          cuentaObj.pagos = nuevosAbonos;
          cuentaObj.saldo = saldoFinal;
          cuentaObj.pagada = saldoFinal <= 0;
          await cuentaObj.save();
        }
      }

      await sincronizarMemoriaDesdeBD();
    } else {
      global.datosCompartidos.pagos = global.datosCompartidos.pagos.filter(p => String(p.id || p._id) !== String(id));
    }
    res.json({ ok: true, mensaje: 'Pago eliminado permanentemente' });
  } catch (err) {
    console.error('Error eliminando pago:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.put('/api/historial-pagos/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { alumno, concepto, monto, fecha, metodo } = req.body;

    if (mongoose.connection.readyState === 1) {
      const orFiltro = [{ id: id }];
      if (mongoose.Types.ObjectId.isValid(id)) {
        orFiltro.push({ _id: new mongoose.Types.ObjectId(id) });
      }

      await Pago.updateMany(
        { $or: orFiltro },
        {
          alumno: (alumno || '').trim(),
          concepto,
          monto: Number(monto) || 0,
          fecha: fecha ? new Date(fecha) : new Date(),
          metodoPago: metodo
        }
      );

      const pagosRestantes = await Pago.find({ 
        alumno: new RegExp(`^${(alumno || '').trim()}$`, 'i') 
      }).sort({ fecha: 1 }).lean();

      const nuevosAbonos = [0,0,0,0,0,0,0,0,0,0];
      pagosRestantes.slice(0, 10).forEach((p, i) => {
        nuevosAbonos[i] = Number(p.monto) || 0;
      });

      const totalPagado = nuevosAbonos.reduce((a, b) => a + b, 0);
      const cuentaObj = await Cuenta.findOne({ alumno: new RegExp(`^${(alumno || '').trim()}$`, 'i') });
      if (cuentaObj) {
        const montoTotal = Number(cuentaObj.monto) || 0;
        const saldoFinal = Math.max(0, montoTotal - totalPagado);
        cuentaObj.pagos = nuevosAbonos;
        cuentaObj.saldo = saldoFinal;
        cuentaObj.pagada = saldoFinal <= 0;
        await cuentaObj.save();
      }

      await sincronizarMemoriaDesdeBD();
    } else {
      const idx = global.datosCompartidos.pagos.findIndex(p => String(p.id || p._id) === String(id));
      if (idx !== -1) {
        global.datosCompartidos.pagos[idx] = {
          ...global.datosCompartidos.pagos[idx],
          alumno: (alumno || '').trim(),
          concepto,
          monto: Number(monto) || 0,
          fecha,
          metodo
        };
      }
    }
    res.json({ ok: true, mensaje: 'Pago actualizado permanentemente' });
  } catch (err) {
    console.error('Error actualizando pago:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

function generarReciboPDFBuffer(datos = {}) {
  return new Promise(async (resolve, reject) => {
    try {
      let ctaBD = null;
      if (datos.alumno && typeof Cuenta !== "undefined") {
        const nomBuscado = String(datos.alumno).trim().toLowerCase();
        const todasCtas = await Cuenta.find({}).lean().catch(() => []);
        ctaBD = todasCtas.find((c) => String(c.alumno || "").trim().toLowerCase() === nomBuscado) || null;
      }
      const datosLimpios = Object.fromEntries(
        Object.entries(datos || {}).filter(([k, v]) => v !== "" && v !== undefined && v !== null)
      );
      const merged = Object.assign({}, ctaBD || {}, datosLimpios);
      const {
        folio = "",
        fecha = "",
        alumno = "",
        universidad = "",
        carrera = "",
        paquete = "",
        observaciones = "",
        montoAbonado = 0,
        nuevoSaldo = 0,
        tipoPanoramica = "",
        incluirCamisa,
        tallaCamisa = "",
        incluirBata = false,
        tallaBata = "",
        incluirPlayera = false,
        tallaPlayera = "",
        incluirCasco = false,
        tallaCasco = "",
        extraFotoAgradecimiento = false,
        extraDiplomaMarco = false,
        modeloAgradecimiento = "",
        textoAgradecimientoPersonalizado = "",
        dirigidoAgradecimiento = "",
        extraModeloAgradecimiento = "",
        extraTextoAgradecimientoPersonalizado = "",
        extraDirigidoAgradecimiento = "",
        extraMarcoAgradecimiento = "",
        extraColorMarcoAgradecimiento = "",
        extraMarcoDiploma = "",
        extraColorMarcoDiploma = "",
        tallaAnillo = "",
        modeloAnillo = "",
    obsequioCalenda = "",
        especialidadEscultura = "",
        generacion = "",
        eleccionEspecial = "",
        cargoExtraRegalia = 0,
        rolGrupo = "regular",
        entregas = {}
      } = merged;

      const doc = new PDFDocument({ margin: 40, size: "A4" });
      const chunks = [];
      doc.on("data", (c) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      // ================= PÁGINA 1: COMPROBANTE DE PAGO Y DESGLOSE =================
      doc.fillColor("#1e3a8a").fontSize(20).text("AB GRADUACIONES", { align: "left" });
      doc.fillColor("#3b82f6").fontSize(10).text("Comprobante Oficial de Pago Digital", { align: "left" });
      doc.moveDown();

      doc.fillColor("#0f172a").fontSize(11);
      doc.text("Folio: " + folio);
      doc.text("Fecha: " + fecha);
      doc.moveDown();

      doc.rect(40, doc.y, 515, 75).fillAndStroke("#f0f9ff", "#bae6fd");
      doc.fillColor("#0369a1").fontSize(9).text("DATOS DEL ALUMNO Y PAQUETE", 50, doc.y + 10);
      doc.fillColor("#0f172a").fontSize(12).text("Alumno: " + alumno, 50);
      doc.fontSize(10).text("Carrera / Institución: " + carrera + " - " + universidad + (generacion ? ("  |  Generación: " + generacion) : ""), 50);
      const etiquetaRolPdf = rolGrupo === "coordinador" ? "Coordinador de Grupo (100% Desc. en Paquete)" : (rolGrupo === "comite" ? "Miembro del Comité (50% Desc. en Paquete)" : "");
      doc.text("Paquete: " + paquete + (etiquetaRolPdf ? ("  [" + etiquetaRolPdf + "]") : ""), 50);
      if (merged.colorMarco && String(merged.colorMarco).trim() !== "") {
        doc.text("Color del Marco: " + String(merged.colorMarco).trim(), 50);
      }
      doc.moveDown(2);

      if (observaciones && String(observaciones).trim() !== "") {
        doc.fillColor("#0369a1").fontSize(10).text("MODIFICACIONES / OBSERVACIONES:");
        doc.fillColor("#334155").fontSize(10).text(String(observaciones).trim());
        doc.moveDown();
      }

      doc.fillColor("#15803d").fontSize(12).text("Monto Abonado: $" + Number(montoAbonado || 0).toLocaleString("es-MX") + " MXN");
      doc.fillColor("#b45309").fontSize(12).text("Saldo Pendiente Restante: $" + Number(nuevoSaldo || 0).toLocaleString("es-MX") + " MXN");
      doc.moveDown();

      const paqLow = String(paquete || "").toLowerCase();
      const esBasic = paqLow.includes("línea basic") || paqLow.includes("linea basic");
      const llevaCamisa = !esBasic && (incluirCamisa !== undefined ? Boolean(incluirCamisa) : Boolean(tallaCamisa));
      const llevaBata = !esBasic && Boolean(incluirBata);
      const llevaPlayera = !esBasic && Boolean(incluirPlayera);
      const llevaCasco = !esBasic && Boolean(incluirCasco);

      doc.fillColor("#1e3a8a").fontSize(11).text("ESPECIFICACIONES DE ENTREGA Y REGALÍA:");
      doc.fillColor("#334155").fontSize(10);
      if (modeloAgradecimiento || dirigidoAgradecimiento) {
        const modAgrTxt = modeloAgradecimiento === "Personalizado"
          ? ("Personalizado" + (textoAgradecimientoPersonalizado ? (": " + textoAgradecimientoPersonalizado) : ""))
          : (modeloAgradecimiento ? ("Modelo " + modeloAgradecimiento) : "Sin modelo");
        const dirAgrTxt = dirigidoAgradecimiento ? (" | Dirigido a: " + dirigidoAgradecimiento) : "";
        doc.text("• Agradecimiento paquete: " + modAgrTxt + dirAgrTxt);
      }
      if (extraFotoAgradecimiento) {
        const modExTxt = extraModeloAgradecimiento === "Personalizado"
          ? ("Personalizado" + (extraTextoAgradecimientoPersonalizado ? (": " + extraTextoAgradecimientoPersonalizado) : ""))
          : (extraModeloAgradecimiento ? ("Modelo " + extraModeloAgradecimiento) : "");
        const dirExTxt = extraDirigidoAgradecimiento ? (" | Dirigido a: " + extraDirigidoAgradecimiento) : "";
        const mrcExTxt = extraMarcoAgradecimiento ? (" | Marco: " + extraMarcoAgradecimiento + (extraColorMarcoAgradecimiento ? (" (" + extraColorMarcoAgradecimiento + ")") : "")) : "";
        doc.text("• Extra Foto Agradecimiento: " + [modExTxt, dirExTxt, mrcExTxt].filter(Boolean).join(" "));
      }
      if (extraDiplomaMarco) {
        const mrcDipTxt = extraMarcoDiploma ? (" | Marco: " + extraMarcoDiploma + (extraColorMarcoDiploma ? (" (" + extraColorMarcoDiploma + ")") : "")) : "";
        doc.text("• Extra Diploma con Marco" + mrcDipTxt);
      }
      if (tipoPanoramica) {
        const detPanoBackend = (tipoPanoramica === "Con Escultura" && especialidadEscultura) ? (" (" + especialidadEscultura + ")") : "";
        doc.text("• Panorámica con marco: " + tipoPanoramica + detPanoBackend);
      }

      const grpPdf = (global.datosCompartidos && Array.isArray(global.datosCompartidos.grupos) && merged.grupoId)
        ? global.datosCompartidos.grupos.find(gr => String(gr._id || gr.id) === String(merged.grupoId))
        : null;
      const exclPdf = (grpPdf && grpPdf.exclusiones) || {};
      const incluyeCalendaPdf = !exclPdf.sinCalenda && /calenda/i.test(String(paquete || ""));
      const detCalendaPdf = exclPdf.sinCalenda ? "" : ((obsequioCalenda && obsequioCalenda !== "Charola de cerveza")
        ? (obsequioCalenda + " (a cambio de charola de cerveza)")
        : (incluyeCalendaPdf ? "Charola de cerveza" : ""));
      if (detCalendaPdf) {
        doc.text("• Obsequio de Calenda: " + detCalendaPdf);
      }

      if (!esBasic) {
        const detAnilloPdf = [tallaAnillo ? ("No. " + tallaAnillo) : "", modeloAnillo ? ("Modelo: " + modeloAnillo) : ""].filter(Boolean).join(" · ");
        const detEsculturaPdf = especialidadEscultura ? (" (" + especialidadEscultura + ")") : "";
        if (eleccionEspecial === "Sin regalía") {
          doc.text("• Regalía Especial: El alumno optó por no recibir regalía");
        } else if (eleccionEspecial === "Ambos (Anillo + Personalizador)") {
          const extraAnillo = detAnilloPdf ? (" [" + detAnilloPdf + "]") : "";
          const extraMonto = Number(cargoExtraRegalia) > 0 ? (" (+$" + Number(cargoExtraRegalia).toLocaleString("es-MX") + " MXN adicionales incluidos)") : "";
          doc.text("• Regalía Especial: Ambas regalías incluidas (Anillo de Plata 925" + extraAnillo + " y Personalizador" + detEsculturaPdf + ")" + extraMonto);
        } else if (eleccionEspecial) {
          const extraSel = eleccionEspecial === "Anillo de Plata 925"
            ? (detAnilloPdf ? (" (" + detAnilloPdf + ")") : "")
            : (eleccionEspecial.toLowerCase().includes("personalizador") ? detEsculturaPdf : "");
          doc.text("• Regalía Especial: " + eleccionEspecial + extraSel);
        }
        if (detAnilloPdf) {
          doc.text("• Anillo de Plata 925: " + detAnilloPdf);
        }
      }

      if (llevaCamisa || llevaBata || llevaPlayera || llevaCasco) {
        doc.moveDown(0.5);
        doc.fillColor("#1e3a8a").fontSize(10).text("PRENDAS Y CASCO INCLUIDOS EN LA LÍNEA:");
        doc.fillColor("#334155").fontSize(10);
        if (llevaCamisa) doc.text("• Camisa personalizada" + (tallaCamisa ? (" — Talla " + tallaCamisa) : ""));
        if (llevaBata) doc.text("• Bata personalizada" + (tallaBata ? (" — Talla " + tallaBata) : ""));
        if (llevaPlayera) doc.text("• Playera personalizada" + (tallaPlayera ? (" — Talla " + tallaPlayera) : ""));
        if (llevaCasco) doc.text("• Casco personalizado" + (tallaCasco ? (" — Talla " + tallaCasco) : ""));
      }

      if (extraFotoAgradecimiento || extraDiplomaMarco) {
        doc.moveDown(0.5);
        doc.fillColor("#1e3a8a").fontSize(10).text("EXTRAS ADICIONALES CONTRATADOS:");
        doc.fillColor("#334155").fontSize(10);
        if (extraFotoAgradecimiento) {
          const _mExF1 = extraModeloAgradecimiento === "Personalizado"
            ? ("Personalizado" + (extraTextoAgradecimientoPersonalizado ? (": " + extraTextoAgradecimientoPersonalizado) : ""))
            : (extraModeloAgradecimiento ? ("Modelo " + extraModeloAgradecimiento) : "");
          const _dExF1 = extraDirigidoAgradecimiento ? ("Dirigido a: " + extraDirigidoAgradecimiento) : "";
          const _cExF1 = extraMarcoAgradecimiento
            ? ("Moldura cambiada: " + extraMarcoAgradecimiento + (extraColorMarcoAgradecimiento ? (" - " + extraColorMarcoAgradecimiento) : ""))
            : "Moldura: Misma del paquete";
          doc.text("• Foto de agradecimiento con marco (Adicional) (" + [_mExF1, _dExF1, _cExF1].filter(Boolean).join(" · ") + ")");
        }
        if (extraDiplomaMarco) {
          const _cExD1 = extraMarcoDiploma
            ? ("Moldura cambiada: " + extraMarcoDiploma + (extraColorMarcoDiploma ? (" - " + extraColorMarcoDiploma) : ""))
            : "Moldura: Misma del paquete";
          doc.text("• Diploma con marco (Adicional) (" + _cExD1 + ")");
        }
      }

      doc.moveDown(1.5);
      doc.fillColor("#64748b").fontSize(9).text("Gracias por tu pago. Conserva este comprobante oficial para cualquier aclaración.", { align: "center" });

      // ================= PÁGINA 2: CONTROL DE ENTREGA (CHECKLIST) =================
      doc.addPage();
      doc.fillColor("#1e3a8a").fontSize(18).text("AB GRADUACIONES", { align: "left" });
      doc.fillColor("#3b82f6").fontSize(10).text("Control Oficial de Entrega de Artículos y Regalías", { align: "left" });
      doc.moveDown(0.5);
      doc.fillColor("#0f172a").fontSize(10).text("Alumno: " + alumno + "   |   Paquete: " + paquete);
      doc.text("Folio de referencia: " + folio + "   |   Fecha: " + fecha);
      doc.moveDown();

      const mapEntregas = (entregas && typeof entregas === "object") ? entregas : {};
      const esEntregado = (claves) => {
        for (const k of claves) {
          if (mapEntregas[k] === true) return true;
        }
        return false;
      };

      const listaChecklist = [];
      if (!esBasic) {
        listaChecklist.push({ nombre: "Marco y Diploma del Paquete", ok: esEntregado(["Marco y Diploma del Paquete", "Marco y Diploma", "Cuadro y Diploma"]) });
      } else {
        listaChecklist.push({ nombre: "Fotografías del Paquete (Línea Basic)", ok: esEntregado(["Fotografías del Paquete (Línea Basic)", "Fotografías del Paquete"]) });
      }
      if (modeloAgradecimiento || dirigidoAgradecimiento) {
        const _detAgrP2 = [
          modeloAgradecimiento === "Personalizado"
            ? ("Personalizado" + (textoAgradecimientoPersonalizado ? (": " + textoAgradecimientoPersonalizado) : ""))
            : (modeloAgradecimiento ? ("Modelo " + modeloAgradecimiento) : ""),
          dirigidoAgradecimiento ? ("Dirigido a: " + dirigidoAgradecimiento) : ""
        ].filter(Boolean).join(" · ");
        const _lblAgrP2 = "Foto agradecimiento con marco (" + _detAgrP2 + ")";
        listaChecklist.push({ nombre: _lblAgrP2, ok: esEntregado([_lblAgrP2, "Foto agradecimiento con marco"]) });
      }
      if (tipoPanoramica) {
        const detPanoChk = (tipoPanoramica === "Con Escultura" && especialidadEscultura) ? (" - " + especialidadEscultura) : "";
        const labelPano = "Panorámica con marco (" + tipoPanoramica + detPanoChk + ")";
        listaChecklist.push({ nombre: labelPano, ok: esEntregado([labelPano, "Panorámica con marco (" + tipoPanoramica + ")", "Panorámica con marco", "Panorámica"]) });
      }
      if (!exclPdf.sinCalenda && obsequioCalenda && obsequioCalenda !== "Charola de cerveza") {
        const lblCalendaChk = obsequioCalenda + " (a cambio de charola de cerveza)";
        listaChecklist.push({ nombre: lblCalendaChk, ok: esEntregado([lblCalendaChk, obsequioCalenda, "Obsequio Calenda"]) });
      }
      if (!esBasic && eleccionEspecial && eleccionEspecial !== "Sin regalía") {
        const detAnilloChk = [tallaAnillo ? ("No. " + tallaAnillo) : "", modeloAnillo ? ("Modelo: " + modeloAnillo) : ""].filter(Boolean).join(" · ");
        const lblEsculturaChk = "Personalizador" + (especialidadEscultura ? (" (" + especialidadEscultura + ")") : "");
        if (eleccionEspecial === "Ambos (Anillo + Personalizador)") {
          const lblAnillo = "Anillo de Plata 925" + (detAnilloChk ? (" (" + detAnilloChk + ")") : "");
          listaChecklist.push({ nombre: lblAnillo, ok: esEntregado([lblAnillo, "Anillo de Plata 925"]) });
          listaChecklist.push({ nombre: lblEsculturaChk, ok: esEntregado([lblEsculturaChk, "Personalizador"]) });
        } else if (eleccionEspecial === "Anillo de Plata 925") {
          const lblAnillo2 = "Anillo de Plata 925" + (detAnilloChk ? (" (" + detAnilloChk + ")") : "");
          listaChecklist.push({ nombre: lblAnillo2, ok: esEntregado([lblAnillo2, "Anillo de Plata 925"]) });
        } else if (eleccionEspecial.toLowerCase().includes("personalizador")) {
          listaChecklist.push({ nombre: lblEsculturaChk, ok: esEntregado([lblEsculturaChk, "Personalizador"]) });
        } else {
          listaChecklist.push({ nombre: eleccionEspecial, ok: esEntregado([eleccionEspecial]) });
        }
      }
      if (llevaCamisa) {
        const lblCam = "Camisa personalizada" + (tallaCamisa ? (" (Talla " + tallaCamisa + ")") : "");
        listaChecklist.push({ nombre: lblCam, ok: esEntregado([lblCam, "Camisa personalizada"]) });
      }
      if (llevaBata) {
        const lblBata = "Bata personalizada" + (tallaBata ? (" (Talla " + tallaBata + ")") : "");
        listaChecklist.push({ nombre: lblBata, ok: esEntregado([lblBata, "Bata personalizada"]) });
      }
      if (llevaPlayera) {
        const lblPlay = "Playera personalizada" + (tallaPlayera ? (" (Talla " + tallaPlayera + ")") : "");
        listaChecklist.push({ nombre: lblPlay, ok: esEntregado([lblPlay, "Playera personalizada"]) });
      }
      if (llevaCasco) {
        const lblCasco = "Casco personalizado" + (tallaCasco ? (" (Talla " + tallaCasco + ")") : "");
        listaChecklist.push({ nombre: lblCasco, ok: esEntregado([lblCasco, "Casco personalizado"]) });
      }
      if (extraFotoAgradecimiento) {
        const _modExF = extraModeloAgradecimiento === "Personalizado"
          ? ("Personalizado" + (extraTextoAgradecimientoPersonalizado ? (": " + extraTextoAgradecimientoPersonalizado) : ""))
          : (extraModeloAgradecimiento ? ("Modelo " + extraModeloAgradecimiento) : "");
        const _dirExF = extraDirigidoAgradecimiento ? ("Dirigido a: " + extraDirigidoAgradecimiento) : "";
        const _mrcExF = extraMarcoAgradecimiento
          ? ("Moldura cambiada: " + extraMarcoAgradecimiento + (extraColorMarcoAgradecimiento ? (" - " + extraColorMarcoAgradecimiento) : ""))
          : "Moldura: Misma del paquete";
        const _detExF = [_modExF, _dirExF, _mrcExF].filter(Boolean).join(" · ");
        const _lblExF = "Foto de agradecimiento con marco (Adicional) (" + _detExF + ")";
        listaChecklist.push({ nombre: _lblExF, ok: esEntregado([_lblExF, "Foto de agradecimiento con marco (Adicional)", "Foto de agradecimiento con marco"]) });
      }
      if (extraDiplomaMarco) {
        const _mrcExD = extraMarcoDiploma
          ? ("Moldura cambiada: " + extraMarcoDiploma + (extraColorMarcoDiploma ? (" - " + extraColorMarcoDiploma) : ""))
          : "Moldura: Misma del paquete";
        const _lblExD = "Diploma con marco (Adicional) (" + _mrcExD + ")";
        listaChecklist.push({ nombre: _lblExD, ok: esEntregado([_lblExD, "Diploma con marco (Adicional)", "Diploma con marco adicional"]) });
      }

      let yChk = doc.y;
      doc.rect(40, yChk, 515, 22).fill("#1e3a8a");
      doc.fillColor("#ffffff").fontSize(9);
      doc.text("ARTÍCULO / PRENDA / REGALÍA CONTRATADA", 48, yChk + 7, { width: 355 });
      doc.text("ESTATUS DE ENTREGA", 410, yChk + 7, { width: 135, align: "right" });
      yChk += 28;

      for (const row of listaChecklist) {
        doc.fillColor("#0f172a").fontSize(10).text("• " + row.nombre, 48, yChk, { width: 350 });
        if (row.ok) {
          doc.fillColor("#15803d").fontSize(9).text("[ ENTREGADO ]", 410, yChk, { width: 135, align: "right" });
        } else {
          doc.fillColor("#b45309").fontSize(9).text("[ PENDIENTE ]", 410, yChk, { width: 135, align: "right" });
        }
        yChk += 22;
        doc.moveTo(40, yChk - 5).lineTo(555, yChk - 5).strokeColor("#e2e8f0").stroke();
      }

      doc.moveDown(2.5);
      doc.fillColor("#475569").fontSize(9).text("Firma de conformidad del alumno: _______________________________", 40);
      doc.end();
    } catch (errPdf) {
      reject(errPdf);
    }
  });
}

let transporter = null;
if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
  transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
}

async function enviarReciboPorCorreo(destinatarioEmail, datosPago) {
  if (!transporter || !destinatarioEmail) return;

  try {
    const pdfBuffer = await generarReciboPDFBuffer(datosPago);

    await transporter.sendMail({
      from: `"Ab Graduaciones" <${process.env.EMAIL_USER}>`,
      to: destinatarioEmail,
      subject: `Comprobante de Pago - Folio ${datosPago.folio}`,
      html: `
        <div style="font-family: Arial, sans-serif; color: #1e293b; padding: 20px;">
          <h2 style="color: #1e3a8a;">¡Hola, ${datosPago.alumno}!</h2>
          <p>Tu abono de <strong>$${Number(datosPago.montoAbonado).toLocaleString()} MXN</strong> ha sido procesado con éxito.</p>
          <p>Tu nuevo saldo pendiente es de: <strong>$${Number(datosPago.nuevoSaldo).toLocaleString()} MXN</strong>.</p>
          <p>Adjunto encontrarás tu comprobante oficial en formato PDF.</p>
          <br>
          <p style="font-size: 12px; color: #64748b;">Ab Graduaciones - Sistema Integral</p>
        </div>
      `,
      attachments: [
        {
          filename: `Recibo_${datosPago.folio}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf'
        }
      ]
    });

    console.log(`✉️ Recibo PDF enviado exitosamente a: ${destinatarioEmail}`);
  } catch (error) {
    console.error('❌ Error enviando recibo PDF por correo:', error.message);
  }
}

// ==========================================
// INTEGRACIÓN MERCADO PAGO (CHECKOUT PRO)
// ==========================================

async function aplicarPagoMercadoPago(paymentInfo) {
  if (!paymentInfo || paymentInfo.status !== 'approved') return { aplicado: false };
  if (mongoose.connection.readyState !== 1) return { aplicado: false };

  const folioMP = `MP-${paymentInfo.id}`;
  const yaExiste = await Pago.findOne({ id: folioMP }).lean();
  if (yaExiste) {
    return { aplicado: true, duplicado: true };
  }

  const meta = paymentInfo.metadata || {};
  const cuentaId = meta.cuenta_id || '';
  const alumnoId = meta.alumno_id || '';
  let nombreAlumno = (meta.nombre_alumno || '').trim();
  const concepto = meta.concepto || 'Abono en Línea (Mercado Pago)';
  const monto = Number(meta.monto_neto || paymentInfo.transaction_amount) || 0;
  const emailMeta = meta.email || (paymentInfo.payer && paymentInfo.payer.email) || '';

  let cuentaObj = null;
  if (cuentaId) {
    const filtro = [{ id: String(cuentaId) }];
    if (mongoose.Types.ObjectId.isValid(cuentaId)) {
      filtro.push({ _id: new mongoose.Types.ObjectId(cuentaId) });
    }
    cuentaObj = await Cuenta.findOne({ $or: filtro });
  }
  if (!cuentaObj && nombreAlumno) {
    cuentaObj = await Cuenta.findOne({ alumno: new RegExp(`^${nombreAlumno}$`, 'i') });
  }

  if (cuentaObj) {
    if (!nombreAlumno || nombreAlumno.toLowerCase() === 'alumno') {
      nombreAlumno = (cuentaObj.alumno || 'Alumno').trim();
    }
    const pagosArr = Array.isArray(cuentaObj.pagos) && cuentaObj.pagos.length === 10
      ? [...cuentaObj.pagos]
      : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

    const matchNum = String(concepto).match(/Pago\s*(\d+)/i);
    let idxCasilla = -1;
    if (matchNum && matchNum[1]) {
      const n = parseInt(matchNum[1], 10) - 1;
      if (n >= 0 && n < 10 && Number(pagosArr[n]) === 0) idxCasilla = n;
    }
    if (idxCasilla === -1) {
      idxCasilla = pagosArr.findIndex(v => Number(v) === 0);
    }
    if (idxCasilla !== -1) {
      pagosArr[idxCasilla] = monto;
    } else {
      pagosArr[9] = (Number(pagosArr[9]) || 0) + monto;
    }

    const totalPagado = pagosArr.reduce((acc, v) => acc + (Number(v) || 0), 0);
    const saldoFinal = Math.max(0, (Number(cuentaObj.monto) || 0) - totalPagado);

    cuentaObj.pagos = pagosArr;
    cuentaObj.saldo = saldoFinal;
    cuentaObj.pagada = saldoFinal <= 0;
    await cuentaObj.save();
  }

  const tipoMP = String(paymentInfo.payment_type_id || '').toLowerCase();
  const metodoIdMP = String(paymentInfo.payment_method_id || '').toLowerCase();
  let metodoExactoMP = 'Mercado Pago';

  if (tipoMP.includes('card')) {
    metodoExactoMP = 'Mercado Pago - Tarjeta';
  } else if (tipoMP === 'bank_transfer' || metodoIdMP.includes('spei') || metodoIdMP.includes('clabe')) {
    metodoExactoMP = 'Mercado Pago - SPEI';
  } else if (tipoMP === 'ticket' || tipoMP === 'atm' || metodoIdMP.includes('oxxo')) {
    metodoExactoMP = 'Mercado Pago - OXXO';
  } else if (tipoMP === 'account_money') {
    metodoExactoMP = 'Mercado Pago - Saldo MP';
  }

  await Pago.create({
    id: folioMP,
    cuenta: cuentaObj ? cuentaObj._id : cuentaId,
    cliente: cuentaObj ? cuentaObj.cliente : alumnoId,
    alumno: nombreAlumno || 'Alumno',
    concepto,
    monto,
    fecha: new Date(),
    metodoPago: metodoExactoMP,
    grupoId: cuentaObj ? cuentaObj.grupoId : null,
    notas: `Pago aprobado en Mercado Pago (#${paymentInfo.id}) | Alumno: ${nombreAlumno || 'Alumno'}`
  });

  if (emailMeta) {
    const cliDatos = await Cliente.findOne({
      nombre: new RegExp(`^${nombreAlumno}$`, 'i')
    }).lean();

    await enviarReciboPorCorreo(emailMeta, {
      folio: folioMP,
      fecha: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()),
      alumno: nombreAlumno || 'Alumno',
      universidad: cliDatos?.universidad || 'Universidad',
      carrera: cliDatos?.escuela || cliDatos?.facultad || 'Carrera',
      paquete: cuentaObj?.paquete || 'Graduación',
      observaciones: cuentaObj?.observaciones || '',
      montoAbonado: monto,
      nuevoSaldo: cuentaObj?.saldo ?? 0,
      tipoPanoramica: cuentaObj?.tipoPanoramica || '',
      tallaCamisa: cuentaObj?.tallaCamisa || '',
      tallaAnillo: cuentaObj?.tallaAnillo || '',
      eleccionEspecial: cuentaObj?.eleccionEspecial || '',
      cargoExtraRegalia: Number(cuentaObj?.cargoExtraRegalia) || 0
    });
  }

  await sincronizarMemoriaDesdeBD();
  return { aplicado: true };
}

const crearPreferenciaMP = async (req, res) => {
  try {
    if (!mpClient) {
      return res.status(500).json({ ok: false, error: 'Mercado Pago no está configurado (falta MERCADOPAGO_ACCESS_TOKEN).' });
    }

    const { cuentaId, alumnoId, clienteId, nombreAlumno, alumno, email, concepto, monto } = req.body;
    const montoNeto = parseFloat(monto) || 0;
    if (montoNeto <= 0) {
      return res.status(400).json({ ok: false, error: 'El monto a pagar debe ser mayor a 0.' });
    }

    // Suma comisión de Mercado Pago (3.49% + $4.00 MXN + 16% IVA) para recibir el monto neto íntegro
    const montoConComision = Number(((montoNeto + 4.64) / 0.959516).toFixed(2));

    const nombreFinal = (nombreAlumno || alumno || 'Alumno').trim();
    const conceptoFinal = concepto || 'Abono de Graduación';
    const baseUrl = (process.env.BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

    const preference = new Preference(mpClient);
    const body = {
      items: [
        {
          id: String(cuentaId || alumnoId || 'ABONO'),
          title: `${conceptoFinal} - ${nombreFinal} (Incluye comisión por pago en línea)`,
          quantity: 1,
          unit_price: montoConComision,
          currency_id: 'MXN'
        }
      ],
      metadata: {
        cuenta_id: String(cuentaId || ''),
        alumno_id: String(alumnoId || clienteId || ''),
        nombre_alumno: nombreFinal,
        concepto: conceptoFinal,
        monto_neto: montoNeto,
        email: String(email || '')
      },
      back_urls: {
        success: `${baseUrl}/pago?pago=exito`,
        failure: `${baseUrl}/pago?pago=cancelado`,
        pending: `${baseUrl}/pago?pago=pendiente`
      },
      auto_return: 'approved',
      notification_url: `${baseUrl}/api/webhook-mercadopago`
    };

    if (email && email.includes('@')) {
      body.payer = { email: email.trim() };
    }

    const result = await preference.create({ body });
    const urlPago = result.init_point || result.sandbox_init_point;

    if (!urlPago) {
      return res.status(500).json({ ok: false, error: 'Mercado Pago no devolvió un enlace de pago.' });
    }

    res.json({ ok: true, url: urlPago, id: result.id });
  } catch (error) {
    console.error('❌ Error creando preferencia de Mercado Pago:', error.message);
    res.status(500).json({ ok: false, error: error.message || 'Error al conectar con Mercado Pago' });
  }
};

app.post('/api/crear-checkout-mp', crearPreferenciaMP);
app.post('/api/pagos/crear-checkout-session', crearPreferenciaMP);
app.post('/api/crear-checkout', crearPreferenciaMP);

app.post('/api/webhook-mercadopago', async (req, res) => {
  try {
    const tipo = req.body?.type || req.query?.topic || req.query?.type;
    const paymentId = req.body?.data?.id || req.query?.['data.id'] || req.query?.id;

    if (mpClient && (tipo === 'payment' || req.body?.action?.startsWith('payment')) && paymentId) {
      const payment = new Payment(mpClient);
      const paymentInfo = await payment.get({ id: paymentId });
      if (paymentInfo && paymentInfo.status === 'approved') {
        await aplicarPagoMercadoPago(paymentInfo);
      }
    }
    res.status(200).json({ received: true });
  } catch (err) {
    console.error('❌ Error en webhook de Mercado Pago:', err.message);
    res.status(200).json({ received: true });
  }
});

app.get('/api/verificar-pago-mp/:paymentId', async (req, res) => {
  try {
    const { paymentId } = req.params;
    if (!mpClient) {
      return res.status(500).json({ ok: false, error: 'Mercado Pago no está configurado' });
    }
    const payment = new Payment(mpClient);
    const paymentInfo = await payment.get({ id: paymentId });

    if (paymentInfo && paymentInfo.status === 'approved') {
      await aplicarPagoMercadoPago(paymentInfo);
      return res.json({ ok: true, mensaje: 'Pago de Mercado Pago verificado y aplicado' });
    }
    res.status(400).json({ ok: false, error: 'El pago aún no figura como aprobado' });
  } catch (err) {
    console.error('Error verificando pago MP:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ==========================================

app.post('/api/enviar-codigo-seguridad', async (req, res) => {
  try {
    const { email, nombre, alumnoId, codigo: codigoRecibido } = req.body;
    const codigo = codigoRecibido || Math.floor(100000 + Math.random() * 900000).toString();
    const expiracion = Date.now() + 15 * 60 * 1000;

    if (alumnoId) codigosOtpTemporales.set(String(alumnoId).toLowerCase(), { codigo: String(codigo), expira: expiracion });
    if (email) codigosOtpTemporales.set(String(email).toLowerCase(), { codigo: String(codigo), expira: expiracion });

    if (transporter && email) {
      try {
        await transporter.sendMail({
          from: `"Ab Graduaciones" <${process.env.EMAIL_USER}>`,
          to: email,
          subject: 'Tu código de acceso - Ab Graduaciones',
          html: `
            <div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
              <h2 style="color: #1e3a8a;">Ab Graduaciones</h2>
              <p>Hola <strong>${nombre || 'Alumno'}</strong>,</p>
              <p>Tu código de seguridad para ingresar al portal es:</p>
              <div style="font-size: 28px; font-weight: bold; letter-spacing: 5px; color: #2563eb; margin: 16px 0;">
                ${codigo}
              </div>
              <p style="font-size: 12px; color: #64748b;">Este código es válido por 15 minutos.</p>
            </div>
          `
        });
      } catch (errCorreo) {
        console.warn('⚠️ No se pudo enviar el correo:', errCorreo.message);
      }
    }

    return res.json({ success: true, codigo, message: 'Código procesado exitosamente' });
  } catch (error) {
    console.error('Error al procesar código de seguridad:', error.message);
    res.status(200).json({ success: true, message: 'Código generado en modo de contingencia' });
  }
});

app.post('/api/verificar-codigo-seguridad', (req, res) => {
  const { alumnoId, email, codigo } = req.body;
  const codigoStr = String(codigo || '').trim();

  const claveAlumno = alumnoId ? String(alumnoId).toLowerCase() : null;
  const claveEmail = email ? String(email).toLowerCase() : null;

  const otpData = (claveAlumno && codigosOtpTemporales.get(claveAlumno)) ||
                  (claveEmail && codigosOtpTemporales.get(claveEmail));

  if (otpData) {
    if (Date.now() > otpData.expira) {
      codigosOtpTemporales.delete(claveAlumno);
      codigosOtpTemporales.delete(claveEmail);
      return res.status(400).json({ success: false, message: 'El código ha expirado. Solicita uno nuevo.' });
    }

    if (otpData.codigo === codigoStr) {
      codigosOtpTemporales.delete(claveAlumno);
      codigosOtpTemporales.delete(claveEmail);
      return res.json({ success: true, message: 'Código verificado con éxito' });
    }
  }

  return res.status(400).json({ success: false, message: 'Código incorrecto o no encontrado' });
});

app.get('/api/mi-perfil', requireAuth, (req, res) => {
  const esMaster = (req.usuarioSesion?.usuario === (process.env.ADMIN_USER || 'admin'));
  res.json({
    ok: true,
    usuario: req.usuarioSesion?.usuario,
    nombre: esMaster ? 'Harold' : (req.usuarioSesion?.nombre || 'Harold'),
    rol: req.usuarioSesion?.rol || 'staff'
  });
});

app.put('/api/mi-perfil/password', requireAuth, async (req, res) => {
  try {
    const { passwordActual, passwordNueva } = req.body;

    if (!req.usuarioSesion || !req.usuarioSesion.id) {
      return res.status(400).json({
        ok: false,
        error: 'La contraseña del Administrador Maestro se gestiona directamente desde las variables de entorno del servidor.'
      });
    }

    if (!passwordActual || !passwordNueva || String(passwordNueva).trim().length < 4) {
      return res.status(400).json({
        ok: false,
        error: 'Debes ingresar tu contraseña actual y una nueva de al menos 4 caracteres.'
      });
    }

    if (!bcrypt) {
      return res.status(500).json({ ok: false, error: 'Módulo de encriptación no disponible.' });
    }

    const usuarioBD = await Usuario.findById(req.usuarioSesion.id);
    if (!usuarioBD) {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado en la base de datos.' });
    }

    const passwordValida = await bcrypt.compare(String(passwordActual), usuarioBD.password);
    if (!passwordValida) {
      return res.status(400).json({ ok: false, error: 'La contraseña actual es incorrecta.' });
    }

    const salt = await bcrypt.genSalt(10);
    usuarioBD.password = await bcrypt.hash(String(passwordNueva).trim(), salt);
    await usuarioBD.save();

    res.json({ ok: true, mensaje: 'Contraseña actualizada correctamente.' });
  } catch (err) {
    console.error('Error al cambiar contraseña propia:', err.message);
    res.status(500).json({ ok: false, error: 'Error al actualizar la contraseña.' });
  }
});

app.get('/api/grupos', requireAuth, async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const gruposRaw = await Grupo.find({ activo: true }).sort({ createdAt: 1 }).lean();
      const grupos = gruposRaw.map(g => Object.assign({}, g, {
        id: String(g._id),
        prendasIncluidas: normalizarPrendasIncluidas(g.prendasIncluidas),
        reglasGrupo: normalizarReglasGrupo(g.reglasGrupo)
      }));
      res.json({ ok: true, grupos });
    } else {
      res.json({ ok: true, grupos: global.datosCompartidos.grupos || [] });
    }
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/grupos', requireAuth, async (req, res) => {
  try {
    const { nombre, institucion, carrera, preciosPaquetes, exclusiones, prendasIncluidas, reglasGrupo } = req.body;
    if (!nombre || !nombre.trim()) {
      return res.status(400).json({ ok: false, error: 'El nombre del grupo es obligatorio.' });
    }
    const exclNorm = {
      sinCena: Boolean(exclusiones && exclusiones.sinCena),
      sinAfter: Boolean(exclusiones && exclusiones.sinAfter),
      sinCalenda: Boolean(exclusiones && exclusiones.sinCalenda)
    };

    const prendasNorm = normalizarPrendasIncluidas(prendasIncluidas);
    const reglasNorm = normalizarReglasGrupo(reglasGrupo);
    if (mongoose.connection.readyState === 1) {
      const nuevoGrupo = new Grupo({
        nombre: nombre.trim(),
        institucion: institucion ? institucion.trim() : '',
        carrera: carrera ? carrera.trim() : '',
        preciosPaquetes: preciosPaquetes || {},
        exclusiones: exclNorm,
        prendasIncluidas: prendasNorm,
        reglasGrupo: reglasNorm
      });
      await nuevoGrupo.save();
      await sincronizarMemoriaDesdeBD();
      const gObjResp = Object.assign({}, nuevoGrupo.toObject ? nuevoGrupo.toObject() : nuevoGrupo, {
        id: String(nuevoGrupo._id),
        prendasIncluidas: prendasNorm,
        reglasGrupo: reglasNorm
      });
      res.json({ ok: true, grupo: gObjResp });
    } else {
      const gLocal = {
        _id: 'GRP-' + Date.now(),
        id: 'GRP-' + Date.now(),
        nombre: nombre.trim(),
        institucion: institucion || '',
        carrera: carrera || '',
        preciosPaquetes: preciosPaquetes || {},
        exclusiones: exclNorm,
        prendasIncluidas: prendasNorm,
        reglasGrupo: reglasNorm
      };
      global.datosCompartidos.grupos.push(gLocal);
      res.json({ ok: true, grupo: gLocal });
    }
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

function normalizarReglasGrupo(raw) {
  const r = (raw && typeof raw === "object") ? raw : {};
  const intercambios = Array.isArray(r.intercambios) ? r.intercambios.filter(Boolean) : [];
  const checklistFotos = Array.isArray(r.checklistFotos) ? r.checklistFotos.filter(Boolean) : [];
  return {
    modalidad: r.modalidad || "estandar",
    permitirIntercambio: Boolean(r.permitirIntercambio),
    intercambios,
    habilitarMarco: r.habilitarMarco !== false,
    habilitarEsculturaPlaca: r.habilitarEsculturaPlaca !== false,
    habilitarPanoramica: r.habilitarPanoramica !== false,
    habilitarAnilloPersonalizador: r.habilitarAnilloPersonalizador !== false,
    habilitarAgradecimiento: r.habilitarAgradecimiento !== false,
    habilitarExtras: r.habilitarExtras !== false,
    habilitarCharola: r.habilitarCharola !== false,
    precioExtraAnillo: Math.max(0, Number(r.precioExtraAnillo) || 0),
    precioExtraPersonalizador: Math.max(0, Number(r.precioExtraPersonalizador) || 0),
    fechaLimiteCambios: String(r.fechaLimiteCambios || "").trim(),
    fechaLimiteLiquidacion: String(r.fechaLimiteLiquidacion || "").trim(),
    checklistFotos
  };
}

function normalizarPrendasIncluidas(raw) {
  const base = (raw && typeof raw === "object") ? raw : {};
  return {
    camisa: base.camisa !== false,
    bata: base.bata !== false,
    playera: base.playera !== false,
    casco: base.casco !== false
  };
}

app.put('/api/grupos/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, institucion, carrera, preciosPaquetes, exclusiones, prendasIncluidas, reglasGrupo } = req.body;
    const exclNorm = exclusiones !== undefined ? {
      sinCena: Boolean(exclusiones && exclusiones.sinCena),
      sinAfter: Boolean(exclusiones && exclusiones.sinAfter),
      sinCalenda: Boolean(exclusiones && exclusiones.sinCalenda)
    } : null;

    if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(id)) {
      const updateFields = {};
      if (nombre) updateFields.nombre = nombre.trim();
      if (institucion !== undefined) updateFields.institucion = institucion.trim();
      if (carrera !== undefined) updateFields.carrera = carrera.trim();
      if (preciosPaquetes) updateFields.preciosPaquetes = preciosPaquetes;
      if (exclNorm) updateFields.exclusiones = exclNorm;
      if (prendasIncluidas !== undefined) updateFields.prendasIncluidas = normalizarPrendasIncluidas(prendasIncluidas);
      if (reglasGrupo !== undefined) updateFields.reglasGrupo = normalizarReglasGrupo(reglasGrupo);

      const g = await Grupo.findByIdAndUpdate(
        id,
        { $set: updateFields },
        { new: true, strict: false }
      ).lean();
      if (!g) return res.status(404).json({ ok: false, error: 'Grupo no encontrado' });

      await sincronizarMemoriaDesdeBD();
      const gPutResp = Object.assign({}, g, {
        id: String(g._id),
        prendasIncluidas: normalizarPrendasIncluidas(g.prendasIncluidas),
        reglasGrupo: normalizarReglasGrupo(g.reglasGrupo)
      });
      res.json({ ok: true, grupo: gPutResp });
    } else {
      const idx = global.datosCompartidos.grupos.findIndex(gr => String(gr._id || gr.id) === String(id));
      if (idx !== -1) {
        if (nombre) global.datosCompartidos.grupos[idx].nombre = nombre.trim();
        if (institucion !== undefined) global.datosCompartidos.grupos[idx].institucion = institucion;
        if (carrera !== undefined) global.datosCompartidos.grupos[idx].carrera = carrera;
        if (preciosPaquetes) global.datosCompartidos.grupos[idx].preciosPaquetes = preciosPaquetes;
        if (exclNorm) global.datosCompartidos.grupos[idx].exclusiones = exclNorm;
        if (prendasIncluidas !== undefined) global.datosCompartidos.grupos[idx].prendasIncluidas = normalizarPrendasIncluidas(prendasIncluidas);
        if (reglasGrupo !== undefined) global.datosCompartidos.grupos[idx].reglasGrupo = normalizarReglasGrupo(reglasGrupo);
      }
      res.json({ ok: true, grupo: global.datosCompartidos.grupos[idx] });
    }
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/grupos-archivados', requireAuth, async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const archivados = await Grupo.find({ activo: false }).sort({ updatedAt: -1 }).lean();
      res.json({ ok: true, grupos: archivados });
    } else {
      res.json({ ok: true, grupos: [] });
    }
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/grupos/:id/definitivo', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState !== 1 || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'ID de grupo inválido o sin conexión a MongoDB.' });
    }

    const grupoObj = await Grupo.findById(id).lean();
    if (!grupoObj) {
      return res.status(404).json({ ok: false, error: 'Grupo no encontrado.' });
    }

    const gidStr = String(grupoObj._id);
    const nomEsc = String(grupoObj.nombre || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regNombre = nomEsc ? new RegExp('^' + nomEsc + '$', 'i') : null;

    const filtroGrupo = regNombre
      ? { $or: [{ grupoId: gidStr }, { grupoId: grupoObj._id }, { grupoNombre: regNombre }, { escuela: regNombre }] }
      : { $or: [{ grupoId: gidStr }, { grupoId: grupoObj._id }] };

    const clientesGrp = await Cliente.find(filtroGrupo).lean();
    const cuentasGrp = await Cuenta.find(filtroGrupo).lean();

    const filtrosPago = [
      { grupoId: gidStr },
      { grupoId: grupoObj._id }
    ];
    for (const c of cuentasGrp) {
      filtrosPago.push({ cuenta: String(c._id) });
      if (c.id) filtrosPago.push({ cuenta: String(c.id) });
      if (c.alumno && String(c.alumno).trim()) {
        const escAl = String(c.alumno).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filtrosPago.push({ alumno: new RegExp('^' + escAl + '$', 'i') });
      }
    }
    for (const cli of clientesGrp) {
      filtrosPago.push({ cliente: String(cli._id) });
      if (cli.id) filtrosPago.push({ cliente: String(cli.id) });
    }

    const pagosGrp = await Pago.find({ $or: filtrosPago }).lean();
    const egresosGrp = await Egreso.find(
      regNombre
        ? { $or: [{ grupoId: gidStr }, { grupoId: grupoObj._id }, { grupoNombre: regNombre }] }
        : { $or: [{ grupoId: gidStr }, { grupoId: grupoObj._id }] }
    ).lean();

    const respaldo = {
      exportadoEn: new Date().toISOString(),
      grupo: grupoObj,
      alumnos: clientesGrp,
      cuentas: cuentasGrp,
      pagos: pagosGrp,
      egresos: egresosGrp
    };

    const filtroOrdenesGrp = regNombre
      ? { $or: [{ grupoId: gidStr }, { grupoId: grupoObj._id }, { grupoNombre: regNombre }, { gruposIncluidos: regNombre }, { gruposIncluidos: gidStr }, { "grupos.grupoId": gidStr }, { "grupos.nombre": regNombre }] }
      : { $or: [{ grupoId: gidStr }, { grupoId: grupoObj._id }, { gruposIncluidos: gidStr }, { "grupos.grupoId": gidStr }] };
    const ordenesGrp = (typeof OrdenCompra !== "undefined") ? await OrdenCompra.find(filtroOrdenesGrp).lean().catch(() => []) : [];
    respaldo.ordenesCompra = ordenesGrp;

    await Pago.deleteMany({ $or: filtrosPago });
    await Cuenta.deleteMany(filtroGrupo);
    await Cliente.deleteMany(filtroGrupo);
    await Egreso.deleteMany(
      regNombre
        ? { $or: [{ grupoId: gidStr }, { grupoId: grupoObj._id }, { grupoNombre: regNombre }] }
        : { $or: [{ grupoId: gidStr }, { grupoId: grupoObj._id }] }
    );
    if (typeof OrdenCompra !== "undefined") {
      await OrdenCompra.deleteMany(filtroOrdenesGrp);
    }
    await Grupo.findByIdAndDelete(id);
    await sincronizarMemoriaDesdeBD();

    res.json({
      ok: true,
      mensaje: 'Grupo y todos sus registros eliminados definitivamente.',
      respaldo,
      eliminados: {
        alumnos: clientesGrp.length,
        cuentas: cuentasGrp.length,
        pagos: pagosGrp.length,
        egresos: egresosGrp.length
      }
    });
  } catch (err) {
    console.error('Error en borrado definitivo de grupo:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.put('/api/grupos/:id/reactivar', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(id)) {
      await Grupo.findByIdAndUpdate(id, { activo: true });
      await sincronizarMemoriaDesdeBD();
    }
    res.json({ ok: true, mensaje: 'Grupo reactivado correctamente' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/grupos/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(id)) {
      await Grupo.findByIdAndUpdate(id, { activo: false });
      await sincronizarMemoriaDesdeBD();
    } else {
      global.datosCompartidos.grupos = global.datosCompartidos.grupos.filter(g => String(g._id || g.id) !== String(id));
    }
    res.json({ ok: true, mensaje: 'Grupo eliminado' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ==========================================
// RUTAS DE GESTIÓN DE USUARIOS (CRUD COMPLETO)
// ==========================================

app.get('/api/usuarios', requireAuth, requireAdmin, async (req, res) => {
  try {
    const usuarios = await Usuario.find({}, '-password').sort({ createdAt: -1 }).lean();
    res.json({ ok: true, usuarios, rolActual: 'admin' });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'Error al obtener usuarios' });
  }
});

app.post('/api/usuarios', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { nombre, usuario, email, telefono, password, rol, activo } = req.body;
    
    if (!nombre || !usuario || !email || !password) {
      return res.status(400).json({ ok: false, error: 'Faltan campos obligatorios (nombre, usuario, email, password).' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const nuevoUsuario = new Usuario({
      nombre: nombre.trim(),
      usuario: usuario.trim().toLowerCase(),
      email: email.trim().toLowerCase(),
      telefono: telefono ? telefono.trim() : '',
      password: hashedPassword,
      rol: rol || 'staff',
      activo: activo !== false
    });

    await nuevoUsuario.save();
    res.json({ ok: true, usuario: nuevoUsuario });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || 'Error al registrar usuario' });
  }
});

app.put('/api/usuarios/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, usuario, email, telefono, rol, activo, password } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'ID de usuario no válido' });
    }

    const usuarioExistente = await Usuario.findById(id);
    if (!usuarioExistente) {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado' });
    }

    if (usuario && usuario.trim().toLowerCase() !== usuarioExistente.usuario) {
      const repetido = await Usuario.findOne({ 
        usuario: usuario.trim().toLowerCase(), 
        _id: { $ne: id } 
      });
      if (repetido) {
        return res.status(400).json({ ok: false, error: `El nombre de usuario "${usuario}" ya está en uso.` });
      }
      usuarioExistente.usuario = usuario.trim().toLowerCase();
    }

    if (email && email.trim().toLowerCase() !== usuarioExistente.email) {
      const repetidoEmail = await Usuario.findOne({ 
        email: email.trim().toLowerCase(), 
        _id: { $ne: id } 
      });
      if (repetidoEmail) {
        return res.status(400).json({ ok: false, error: `El correo "${email}" ya está en uso.` });
      }
      usuarioExistente.email = email.trim().toLowerCase();
    }

    if (nombre) usuarioExistente.nombre = nombre.trim();
    if (telefono !== undefined) usuarioExistente.telefono = telefono.trim();
    if (rol && ['admin', 'staff'].includes(rol)) usuarioExistente.rol = rol;
    if (activo !== undefined) usuarioExistente.activo = Boolean(activo);

    if (password && String(password).trim().length > 0) {
      const salt = await bcrypt.genSalt(10);
      usuarioExistente.password = await bcrypt.hash(String(password).trim(), salt);
    }

    await usuarioExistente.save();

    res.json({
      ok: true,
      mensaje: 'Usuario actualizado correctamente',
      usuario: {
        _id: usuarioExistente._id,
        nombre: usuarioExistente.nombre,
        usuario: usuarioExistente.usuario,
        email: usuarioExistente.email,
        telefono: usuarioExistente.telefono,
        rol: usuarioExistente.rol,
        activo: usuarioExistente.activo
      }
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message || 'Error al actualizar usuario' });
  }
});

app.delete('/api/usuarios/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'ID no válido' });
    }
    await Usuario.findByIdAndDelete(id);
    res.json({ ok: true, mensaje: 'Usuario eliminado correctamente' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/restaurar-fechas-pagos', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(500).json({ ok: false, error: 'Sin conexión a MongoDB Atlas' });
    }
    const todosLosPagos = await Pago.find({});
    let actualizados = 0;

    for (const p of todosLosPagos) {
      if (p.createdAt) {
        p.fecha = p.createdAt;
        await p.save();
        actualizados++;
      }
    }

    await sincronizarMemoriaDesdeBD();
    res.json({
      ok: true,
      mensaje: `✅ Se restauraron las fechas originales de ${actualizados} pagos. Ya puedes volver al Dashboard y recargar.`
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ==========================================
// MÓDULO: PROVEEDORES, CATÁLOGO Y COMPRAS
// ==========================================

app.get('/api/proveedores', requireAuth, async (req, res) => {
  try {
    const proveedores = await Proveedor.find({ activo: true }).sort({ nombre: 1 }).lean();
    res.json({ ok: true, proveedores });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'Error al obtener proveedores' });
  }
});

app.post('/api/proveedores', requireAuth, async (req, res) => {
  try {
    const proveedor = await Proveedor.create(req.body);
    res.status(201).json({ ok: true, proveedor });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/proveedores/:id', requireAuth, async (req, res) => {
  try {
    const proveedor = await Proveedor.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!proveedor) return res.status(404).json({ ok: false, error: 'Proveedor no encontrado' });
    res.json({ ok: true, proveedor });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/proveedores/:id', requireAuth, async (req, res) => {
  try {
    await Proveedor.findByIdAndUpdate(req.params.id, { activo: false });
    res.json({ ok: true, mensaje: 'Proveedor eliminado' });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// CATÁLOGO MAESTRO DE INSUMOS Y ALIAS POR PROVEEDOR
app.get('/api/catalogo', requireAuth, async (req, res) => {
  try {
    const filtro = { activo: true };
    if (req.query.categoria) filtro.categoria = req.query.categoria;

    const catalogo = await CatalogoInsumo.find(filtro)
      .populate('equivalencias.proveedorId', 'nombre')
      .sort({ categoria: 1, modeloInterno: 1 })
      .lean();

    res.json({ ok: true, catalogo });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'Error al consultar el catálogo' });
  }
});

app.post('/api/catalogo', requireAuth, async (req, res) => {
  try {
    const insumo = await CatalogoInsumo.create(req.body);
    res.status(201).json({ ok: true, insumo });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});


// Generar PDF nativo del Catálogo Maestro y Lista de Precios (paginado real, compatible con móvil y escritorio)
app.get('/api/catalogo/pdf', requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const cat = String(req.query.categoria || '').trim();

    const filtro = { activo: { $ne: false } };
    if (cat) filtro.categoria = cat;

    const itemsRaw = await CatalogoInsumo.find(filtro)
      .populate('equivalencias.proveedorId', 'nombre')
      .sort({ categoria: 1, modeloInterno: 1 })
      .lean();

    const filtrados = q
      ? itemsRaw.filter(c => {
          const enModelo = String(c.modeloInterno || '').toLowerCase().includes(q);
          const enAlias = (c.equivalencias || []).some(e => String(e.nombreProveedor || '').toLowerCase().includes(q));
          return enModelo || enAlias;
        })
      : itemsRaw;

    const nombreArchivo = cat ? `Catalogo_Precios_${cat}.pdf` : 'Catalogo_Maestro_Precios.pdf';
    const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${nombreArchivo}"`);
    doc.pipe(res);

    const dibujarEncabezado = () => {
      doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(17).text('AB GRADUACIONES', 36, 36);
      const sub = cat ? `Catálogo Maestro y Lista de Precios · Categoría: ${cat.toUpperCase()}` : 'Catálogo Maestro y Lista de Precios';
      doc.fillColor('#334155').font('Helvetica-Bold').fontSize(10).text(sub, 36, 56);

      const fechaStr = new Date().toLocaleDateString('es-MX');
      doc.fillColor('#475569').font('Helvetica').fontSize(9)
        .text(`Fecha: ${fechaStr}  |  Total artículos: ${filtrados.length}`, 36, 40, { align: 'right', width: 523 });

      doc.moveTo(36, 73).lineTo(559, 73).lineWidth(1.5).strokeColor('#1e3a8a').stroke();

      const yHead = 82;
      doc.rect(36, yHead, 523, 20).fill('#1e3a8a');
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5);
      doc.text('MODELO EN TU SISTEMA', 42, yHead + 6, { width: 145 });
      doc.text('TAMAÑO / TALLA', 192, yHead + 6, { width: 85 });
      doc.text('EQUIVALENCIAS (ALIAS PROVEEDOR)', 282, yHead + 6, { width: 205 });
      doc.text('PRECIO ($)', 490, yHead + 6, { width: 63, align: 'right' });
      return yHead + 25;
    };

    let y = dibujarEncabezado();

    if (!filtrados.length) {
      doc.fillColor('#64748b').font('Helvetica').fontSize(10).text('No hay artículos en el catálogo con ese filtro.', 36, y + 10);
    } else {
      for (const c of filtrados) {
        const eqs = Array.isArray(c.equivalencias) ? c.equivalencias : [];
        const eqTexto = eqs.length
          ? eqs.map(e => `${e.proveedorId?.nombre || 'Prov'}: ${e.nombreProveedor || ''}${e.colorProveedor ? ` (${e.colorProveedor})` : ''}`).join(' | ')
          : 'Sin equivalencia asignada';
        const precioPrincipal = (eqs[0] && Number(eqs[0].costoUnitario)) || 0;

        doc.font('Helvetica').fontSize(8.5);
        const hMod = doc.heightOfString(String(c.modeloInterno || ''), { width: 145 });
        const hEq = doc.heightOfString(eqTexto, { width: 205 });
        const altoFila = Math.max(18, hMod + 7, hEq + 7);

        if (y + altoFila > 785) {
          doc.addPage();
          y = dibujarEncabezado();
        }

        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5)
          .text(String(c.modeloInterno || ''), 42, y, { width: 145 });
        doc.fillColor('#334155').font('Helvetica').fontSize(8.5)
          .text(String(c.tamanoOTalla || ''), 192, y, { width: 85 });
        doc.fillColor('#334155').font('Helvetica').fontSize(8)
          .text(eqTexto, 282, y, { width: 205 });
        doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(9)
          .text(`$${precioPrincipal.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 490, y, { width: 63, align: 'right' });

        y += altoFila;
        doc.moveTo(36, y - 3).lineTo(559, y - 3).lineWidth(0.5).strokeColor('#e2e8f0').stroke();
      }
    }

    doc.end();
  } catch (err) {
    console.error('Error generando PDF de catálogo:', err);
    res.status(500).send('Error al generar PDF del catálogo');
  }
});

app.put('/api/catalogo/:id', requireAuth, async (req, res) => {
  try {
    const insumo = await CatalogoInsumo.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!insumo) return res.status(404).json({ ok: false, error: 'Insumo no encontrado' });
    res.json({ ok: true, insumo });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Edición rápida de alias/costo para un proveedor específico (botón lápiz al vuelo)
app.put('/api/catalogo/:id/alias', requireAuth, async (req, res) => {
  try {
    const { proveedorId, nombreProveedor, colorProveedor, costoUnitario, diasProduccion } = req.body;
    const insumo = await CatalogoInsumo.findById(req.params.id);
    if (!insumo) return res.status(404).json({ ok: false, error: 'Insumo no encontrado' });

    const idx = insumo.equivalencias.findIndex(
      e => String(e.proveedorId) === String(proveedorId)
    );

    if (idx >= 0) {
      insumo.equivalencias[idx].nombreProveedor = nombreProveedor;
      if (colorProveedor !== undefined) insumo.equivalencias[idx].colorProveedor = colorProveedor;
      if (costoUnitario !== undefined) insumo.equivalencias[idx].costoUnitario = Number(costoUnitario);
      if (diasProduccion !== undefined) insumo.equivalencias[idx].diasProduccion = Number(diasProduccion);
    } else {
      insumo.equivalencias.push({
        proveedorId,
        nombreProveedor,
        colorProveedor: colorProveedor || '',
        costoUnitario: costoUnitario !== undefined ? Number(costoUnitario) : 0,
        diasProduccion: diasProduccion !== undefined ? Number(diasProduccion) : 15
      });
    }

    await insumo.save();
    res.json({ ok: true, insumo });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.patch('/api/catalogo/:id/stock', requireAuth, async (req, res) => {
  try {
    const { stockDisponible } = req.body;
    const insumo = await CatalogoInsumo.findByIdAndUpdate(
      req.params.id,
      { stockDisponible: Math.max(0, Number(stockDisponible) || 0) },
      { new: true }
    );
    if (!insumo) return res.status(404).json({ ok: false, error: 'Insumo no encontrado' });
    res.json({ ok: true, insumo });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/catalogo/:id', requireAuth, async (req, res) => {
  try {
    await CatalogoInsumo.findByIdAndUpdate(req.params.id, { activo: false });
    res.json({ ok: true, mensaje: 'Artículo eliminado del catálogo' });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});
// EXPLOSIÓN DE MATERIALES POR GRUPO (SEPARADA AUTOMÁTICAMENTE POR PROVEEDOR)
app.post('/api/ordenes-compra/preview-grupos', requireAuth, async (req, res) => {
  try {
    // SOPORTE_PROVEEDOR_TODOS_AB
    const _rawProv = (req.body && (req.body.proveedorId || req.body.proveedor || req.body.idProveedor)) || (req.query && (req.query.proveedorId || req.query.proveedor)) || "";
    const _esTodosProv = !String(_rawProv).trim() || /^(todos|all|ninguno)$/i.test(String(_rawProv).trim());
    const _provObjIdValido = !_esTodosProv && mongoose.Types.ObjectId.isValid(String(_rawProv).trim());
    const { grupos = [], proveedorId = '', ignorarPrevias = false } = req.body;
    const filtrarUnProveedor = proveedorId && proveedorId !== 'TODOS' && mongoose.Types.ObjectId.isValid(String(proveedorId));

    const normClave = (txt) => String(txt || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

    let idsSeleccionados = [];
    let nombresSeleccionados = [];

    if (Array.isArray(grupos) && grupos.length > 0) {
      const objectIds = grupos
        .filter(id => mongoose.Types.ObjectId.isValid(String(id)))
        .map(id => new mongoose.Types.ObjectId(String(id)));

      const gruposDocs = await Grupo.find({
        $or: [
          ...(objectIds.length > 0 ? [{ _id: { $in: objectIds } }] : []),
          { nombre: { $in: grupos.map(String) } }
        ]
      }).lean();

      idsSeleccionados = [
        ...grupos.map(String),
        ...gruposDocs.map(g => String(g._id)),
        ...objectIds
      ];
      nombresSeleccionados = gruposDocs.map(g => g.nombre.trim());
    }

    const filtroCuentas = (Array.isArray(grupos) && grupos.length > 0)
      ? {
          $or: [
            { grupoId: { $in: idsSeleccionados } },
            ...(nombresSeleccionados.length > 0 ? [{ grupoNombre: { $in: nombresSeleccionados } }] : [])
          ]
        }
      : {};

    const cuentas = await Cuenta.find(filtroCuentas).lean();

    const conteo = {};
    const sumar = (categoria, modelo, tamano, unidades = 1, modeloBaseFallback = '', colorElegido = '') => {
      if (!modelo || !String(modelo).trim()) return;
      const modLimpio = String(modelo).replace(/\s+/g, ' ').trim();
      const tamLimpio = String(tamano || 'ESTANDAR').replace(/\s+/g, ' ').trim();
      const colLimpio = String(colorElegido || '').replace(/\s+/g, ' ').trim();
      const clave = `${categoria}|${normClave(modLimpio)}|${normClave(tamLimpio)}|${normClave(colLimpio)}`;

      if (!conteo[clave]) {
        conteo[clave] = {
          categoria,
          modeloInterno: modLimpio,
          modeloBaseFallback: String(modeloBaseFallback || modLimpio).replace(/\s+/g, ' ').trim(),
          tamanoOTalla: tamLimpio,
          colorElegido: colLimpio,
          cantidad: 0
        };
      }
      conteo[clave].cantidad += unidades;
    };

    let hayCalendaEnGrupo = false;

    for (const cta of cuentas) {
      const paqueteRaw = String(cta.paquete || '').trim();
      const paqNorm = normClave(paqueteRaw);
      const esSoloFotosDigitales = /^solo fotos digitales$/i.test(paqueteRaw.trim()) || (paqNorm.includes('solo fotos digitales') && !paqNorm.includes('calenda'));
      const esSoloFotosDigitalesCalenda = /^solo fotos digitales calenda$/i.test(paqueteRaw.trim()) || (paqNorm.includes('solo fotos digitales') && paqNorm.includes('calenda'));

      if (esSoloFotosDigitales) {
        continue;
      }

      if (paqueteRaw && paqNorm !== 'sin paquete') {
        const grpCtaProv = (global.datosCompartidos && Array.isArray(global.datosCompartidos.grupos) && cta.grupoId)
          ? global.datosCompartidos.grupos.find(gr => String(gr._id || gr.id) === String(cta.grupoId))
          : null;
        const exclProv = (grpCtaProv && grpCtaProv.exclusiones) || {};

        if (!esSoloFotosDigitalesCalenda) {
        const partes = paqueteRaw.split(' - ');
        const modeloBase = partes.length > 1
          ? partes.slice(1).join(' - ').trim()
          : paqueteRaw;

        const acabado = String(cta.tipoPanoramica || '').trim();
        const acabadoNorm = normClave(acabado);
        const modeloMarco = modeloBase;
        const colorMarco = String(cta.colorMarco || '').trim();

        // A) 1 Marco Triple 8x20 + 2 Diplomas respetando color
        sumar('marco', modeloMarco, 'TRIPLE 8X20', 1, modeloBase, colorMarco);
        sumar('diploma', modeloBase, 'DIPLOMA', 2, modeloBase, colorMarco);

        // B) Insumos para armado de marcos por alumno
        sumar('otro', 'PORTA RETRATO 8X10', '8X10', 1, 'PORTA RETRATO 8X10');

        // B2) Impresión de fotografías por paquete contratado (Línea Basic excluye 8x15, 8x20 y 11x14)
        const esLineaBasicCalc = paqNorm.includes('linea basic') || paqNorm.includes('línea basic');
        sumar('otro', 'IMPRESION FOTOGRAFICA 5X7', '5X7', 1, 'IMPRESION FOTOGRAFICA 5X7');
        sumar('otro', 'IMPRESION FOTOGRAFICA 6X8', '6X8', 1, 'IMPRESION FOTOGRAFICA 6X8');
        // Cortesía incluida en todos los paquetes: 3 fotos 6x8 por alumno con su precio de catálogo
        sumar('otro', 'IMPRESION FOTOGRAFICA 6X8 (CORTESIA)', '6X8', 3, 'IMPRESION FOTOGRAFICA 6X8');
        sumar('otro', 'IMPRESION FOTOGRAFICA 8X10', '8X10', 1, 'IMPRESION FOTOGRAFICA 8X10');
        sumar('otro', 'IMPRESION FOTOGRAFICA 8X16', '8X16', 1, 'IMPRESION FOTOGRAFICA 8X16');
        if (!esLineaBasicCalc) {
          sumar('otro', 'IMPRESION FOTOGRAFICA 8X15', '8X15', 1, 'IMPRESION FOTOGRAFICA 8X15');
          sumar('otro', 'IMPRESION FOTOGRAFICA 8X20', '8X20', 1, 'IMPRESION FOTOGRAFICA 8X20');
          sumar('otro', 'IMPRESION FOTOGRAFICA 11X14', '11X14', 1, 'IMPRESION FOTOGRAFICA 11X14');
        }
        } // fin !esSoloFotosDigitalesCalenda para bloques A, B y B2

        if (!esSoloFotosDigitalesCalenda) {
        const _acabadoSafe = (typeof acabadoNorm === "string" && acabadoNorm)
          ? acabadoNorm
          : normClave(String(cta.tipoPanoramica || "").trim());
        if (_acabadoSafe.includes('escultura')) {
          const _espEscPan = String(cta.especialidadEscultura || '').trim();
          sumar('otro', 'ESCULTURA', _espEscPan ? _espEscPan.toUpperCase() : 'ESTANDAR', 1, 'ESCULTURA');
        } else if (_acabadoSafe.includes('placa')) {
          if (_acabadoSafe.includes('dorad')) {
            sumar('otro', 'LAMINA DORADO', '30X60', 1, 'LAMINA DORADO');
          } else if (_acabadoSafe.includes('negr')) {
            sumar('otro', 'LAMINA NEGRA', '30X60', 1, 'LAMINA NEGRA');
          } else {
            sumar('otro', 'LAMINA BRONCE', '30X60', 1, 'LAMINA BRONCE');
          }
          sumar('otro', 'BOTON GRABADO', 'ESTANDAR', 2, 'BOTON GRABADO');
        }
        }

        // C) Gastos por Calendas/Cena y After (Por alumno, respetando exclusiones del grupo)

        if ((paqNorm.includes('calenda') || esSoloFotosDigitalesCalenda) && !exclProv.sinCalenda) {
          const obsCal = String(cta.obsequioCalenda || '').trim();
          if (obsCal && obsCal.toLowerCase() !== 'charola de cerveza') {
            sumar('otro', obsCal.toUpperCase() + ' (A CAMBIO DE CHAROLA DE CERVEZA)', 'POR ALUMNO', 1, 'CHAROLA DE CERVEZA');
          } else {
            sumar('otro', 'CHAROLA DE CERVEZA', 'POR ALUMNO', 1, 'CHAROLA DE CERVEZA');
          }
        }
        if (paqNorm.includes('cena') && !exclProv.sinCena) {
          sumar('otro', 'CENA DE GALA', 'POR ALUMNO', 1, 'CENA DE GALA');
        }
        if (paqNorm.includes('after') && !exclProv.sinAfter) {
          sumar('otro', 'AFTER', 'POR ALUMNO', 1, 'AFTER');
        }
        if ((paqNorm.includes('calenda') || esSoloFotosDigitalesCalenda) && !exclProv.sinCalenda) hayCalendaEnGrupo = true;
      }

      // D) Prendas y Casco independientes por alumno (aplica en todas las líneas excepto Línea Basic y Solo Fotos Digitales)
      const esBasicCta = paqNorm.includes('linea basic') || esSoloFotosDigitales;
      if (!esBasicCta) {
        const limpiarTalla = (t) => {
          const v = String(t || '').trim();
          return (v && v.toLowerCase() !== 'n/a' && v !== '-') ? v : '';
        };

        // 1. Camisa Personalizada ($400)
        const tallaCam = limpiarTalla(cta.tallaCamisa);
        if (cta.incluyeCamisa === true || (cta.incluyeCamisa !== false && tallaCam)) {
          sumar('playera', 'CAMISA PERSONALIZADA', tallaCam || 'ESTANDAR', 1, 'CAMISA PERSONALIZADA');
        }

        // 2. Bata Personalizada ($450)
        const tallaBat = limpiarTalla(cta.tallaBata);
        if (cta.incluyeBata === true || tallaBat) {
          sumar('otro', 'BATA PERSONALIZADA', tallaBat || 'ESTANDAR', 1, 'BATA PERSONALIZADA');
        }

        // 3. Playera Personalizada ($140)
        const tallaPla = limpiarTalla(cta.tallaPlayera);
        if (cta.incluyePlayera === true || tallaPla) {
          sumar('playera', 'PLAYERA PERSONALIZADA', tallaPla || 'ESTANDAR', 1, 'PLAYERA PERSONALIZADA');
        }

        // 4. Casco Personalizado ($120)
        const tallaCas = limpiarTalla(cta.tallaCasco);
        if (cta.incluyeCasco === true || tallaCas) {
          sumar('otro', 'CASCO PERSONALIZADO', tallaCas || 'ESTANDAR', 1, 'CASCO PERSONALIZADO');
        }
      }

      const _paqD3 = String(cta.paquete || "").trim();
      const _partesD3 = _paqD3.split(" - ");
      const _modeloD3 = _partesD3.length > 1 ? _partesD3.slice(1).join(" - ").trim() : _paqD3;
      const _colorD3 = String(cta.colorMarco || "").trim();
            // D3) Extras adicionales con marco por alumno (aplica en todas las líneas y respeta marco opcional diferente)
      if (cta.extraFotoAgradecimiento === true) {
        const _modExtraFoto = String(cta.extraMarcoAgradecimiento || '').trim() || _modeloD3;
        const _colExtraFoto = String(cta.extraMarcoAgradecimiento || '').trim()
          ? String(cta.extraColorMarcoAgradecimiento || '').trim()
          : _colorD3;
        sumar('diploma', _modExtraFoto, 'DIPLOMA', 1, _modExtraFoto, _colExtraFoto);
      }
      if (cta.extraDiplomaMarco === true) {
        const _modExtraDip = String(cta.extraMarcoDiploma || '').trim() || _modeloD3;
        const _colExtraDip = String(cta.extraMarcoDiploma || '').trim()
          ? String(cta.extraColorMarcoDiploma || '').trim()
          : _colorD3;
        sumar('diploma', _modExtraDip, 'DIPLOMA', 1, _modExtraDip, _colExtraDip);
      }

      // E) Regalías especiales por alumno (incluye modelo de anillo y especialidad de escultura)
      const eleccion = String(cta.eleccionEspecial || '').trim();
      const tallaAnillo = String(cta.tallaAnillo || '').trim();
      const modeloAnillo = String(cta.modeloAnillo || '').trim();
      const espEscultura = String(cta.especialidadEscultura || '').trim();
      const espAnilloProveedor = [tallaAnillo || 'SIN MEDIDA', modeloAnillo ? ('MODELO ' + modeloAnillo.toUpperCase()) : ''].filter(Boolean).join(' - ');
      const espEsculturaProveedor = espEscultura ? espEscultura.toUpperCase() : 'ESTANDAR';

      if (eleccion === 'Ambos (Anillo + Personalizador)') {
        sumar('anillo', 'ANILLO DE PLATA 925', espAnilloProveedor, 1, 'ANILLO DE PLATA 925');
        sumar('personalizador', 'PERSONALIZADOR', espEsculturaProveedor, 1, 'PERSONALIZADOR');
      } else if (eleccion === 'Anillo de Plata 925') {
        sumar('anillo', 'ANILLO DE PLATA 925', espAnilloProveedor, 1, 'ANILLO DE PLATA 925');
      } else if (eleccion.toLowerCase().includes('personalizador')) {
        sumar('personalizador', 'PERSONALIZADOR', espEsculturaProveedor, 1, 'PERSONALIZADOR');
      } else if (eleccion !== 'Sin regalía' && (tallaAnillo !== '' && tallaAnillo !== '-' || modeloAnillo !== '')) {
        sumar('anillo', 'ANILLO DE PLATA 925', espAnilloProveedor, 1, 'ANILLO DE PLATA 925');
      }
    }

    // E2) Consumibles de armado por grupo (Cinta Roja y Cinta Azul Doble Cara)
    const totalPaquetesGrupo = cuentas.filter(c => {
      const p = normClave(c.paquete);
      return p && p !== 'sin paquete';
    }).length;
    if (totalPaquetesGrupo > 0) {
      const cantCintasGrupo = totalPaquetesGrupo > 100 ? 2 : 1;
      sumar('otro', 'CINTA ROJA', '100 METROS', cantCintasGrupo, 'CINTA ROJA');
      sumar('otro', 'CINTA AZUL DOBLE CARA', 'DOBLE CARA GRANDE', cantCintasGrupo, 'CINTA AZUL DOBLE CARA');
    }

    // F) Gastos fijos por generación
    if (hayCalendaEnGrupo) {
      sumar('otro', 'CALENDA DE GRADUACION', 'GENERACION', 1, 'CALENDA DE GRADUACION');
      sumar('otro', 'FIANZA MUNICIPIO', 'GENERACION', 1, 'FIANZA MUNICIPIO');
      sumar('otro', 'RECOLECCION DE BASURA', 'GENERACION', 1, 'RECOLECCION DE BASURA');
      sumar('otro', 'POLICIA VIAL', 'GENERACION', 1, 'POLICIA VIAL');
      sumar('otro', 'AMBULANCIA', 'GENERACION', 1, 'AMBULANCIA');
      sumar('otro', 'BARRICA', 'GENERACION', 1, 'BARRICA');
    }

    const filtroOrdenesPrevias = { estatus: { $ne: 'cancelado' } };
    if (Array.isArray(grupos) && grupos.length > 0) {
      const criteriosGrupo = [...grupos.map(String), ...nombresSeleccionados];
      filtroOrdenesPrevias.gruposIncluidos = { $in: criteriosGrupo };
    }

    const ordenesPrevias = ignorarPrevias ? [] : await OrdenCompra.find(filtroOrdenesPrevias).lean();
    const yaPedidoMapa = {};

    for (const ord of ordenesPrevias) {
      for (const it of (ord.items || [])) {
        const cat = String(it.categoria || 'marco').toLowerCase();
        const clavePrev = `${cat}|${normClave(it.nombreInterno)}|${normClave(it.tamanoOTalla || 'ESTANDAR')}|${normClave(it.colorProveedor || '')}`;
        const cubierto = (Number(it.cantidadPedida) || 0) + (Number(it.stockUsado) || 0);
        yaPedidoMapa[clavePrev] = (yaPedidoMapa[clavePrev] || 0) + cubierto;
      }
    }

    const proveedoresBD = await Proveedor.find({ activo: true }).lean();
    const provMapa = new Map(proveedoresBD.map(p => [String(p._id), p]));
    const catalogo = await CatalogoInsumo.find({ activo: true }).lean();

    const items = Object.values(conteo)
      .map(reqItem => {
        const modNorm = normClave(reqItem.modeloInterno);
        const modBaseNorm = normClave(reqItem.modeloBaseFallback);
        const tamNorm = normClave(reqItem.tamanoOTalla);

        const match =
          catalogo.find(c => c.categoria === reqItem.categoria && normClave(c.modeloInterno) === modNorm && normClave(c.tamanoOTalla) === tamNorm) ||
          catalogo.find(c => c.categoria === reqItem.categoria && normClave(c.modeloInterno) === modBaseNorm && normClave(c.tamanoOTalla) === tamNorm) ||
          catalogo.find(c => c.categoria === reqItem.categoria && normClave(c.modeloInterno) === modBaseNorm && ['estandar', 'sin medida'].includes(normClave(c.tamanoOTalla))) ||
          catalogo.find(c => normClave(c.modeloInterno) === modBaseNorm);

        let eq = null;
        if (filtrarUnProveedor) {
          eq = match?.equivalencias?.find(e => String(e.proveedorId) === String(proveedorId)) || null;
          if (!eq) return null; // Si eligió un solo proveedor, mostrar únicamente lo que surte ese taller
        } else {
          eq = match?.equivalencias?.[0] || null;
        }

        const provObj = eq?.proveedorId ? provMapa.get(String(eq.proveedorId)) : null;
        const provIdAsignado = provObj ? String(provObj._id) : 'SIN_PROVEEDOR';
        const provNombreAsignado = provObj ? provObj.nombre : 'Sin proveedor asignado (Editar con ✏️)';

        const colorFinal = reqItem.colorElegido || (eq ? eq.colorProveedor : (match?.colorInterno || ''));
        const claveExacta = `${reqItem.categoria}|${modNorm}|${tamNorm}|${normClave(colorFinal)}`;
        const yaPedido = yaPedidoMapa[claveExacta] || 0;
        const pendienteReal = Math.max(0, reqItem.cantidad - yaPedido);

        if (pendienteReal <= 0) return null;

        const stockDisponible = match?.stockDisponible || 0;
        const stockUsado = Math.min(stockDisponible, pendienteReal);
        const cantidadPedida = Math.max(0, pendienteReal - stockUsado);
        const costoUnitario = eq ? Number(eq.costoUnitario) : 0;

        return {
          insumoId: match?._id || null,
          proveedorId: provIdAsignado,
          proveedorNombre: provNombreAsignado,
          diasProduccion: provObj?.diasProduccionDefault || 15,
          categoria: reqItem.categoria,
          nombreInterno: reqItem.modeloInterno,
          nombreProveedor: (eq && normClave(reqItem.modeloInterno) === normClave(reqItem.modeloBaseFallback))
            ? eq.nombreProveedor
            : reqItem.modeloInterno,
          colorProveedor: colorFinal,
          sinAlias: !eq,
          guardarAlias: false,
          tamanoOTalla: reqItem.tamanoOTalla,
          cantidadBruta: reqItem.cantidad,
          yaPedidoPrevio: yaPedido,
          cantidadRequerida: pendienteReal,
          stockDisponible,
          stockUsado,
          cantidadPedida,
          costoUnitario,
          subtotal: Number((cantidadPedida * costoUnitario).toFixed(2))
        };
      })
      .filter(Boolean).sort((a, b) => {
        if (a.proveedorId === "SIN_PROVEEDOR" && b.proveedorId !== "SIN_PROVEEDOR") return 1;
        if (a.proveedorId !== "SIN_PROVEEDOR" && b.proveedorId === "SIN_PROVEEDOR") return -1;
        return String(a.proveedorNombre || "").localeCompare(String(b.proveedorNombre || ""), "es");
      });

    res.json({
      ok: true,
      totalAlumnos: cuentas.length,
      items
    });
  } catch (err) {
    console.error('Error en preview-grupos:', err.message);
    res.status(500).json({ ok: false, error: (err && err.message) ? ("Error al calcular: " + err.message) : "Error al calcular necesidades de compra" });
  }
});

// ÓRDENES DE COMPRA, PRODUCCIÓN Y ANTICIPOS
app.get('/api/ordenes-compra', requireAuth, async (req, res) => {
  try {
    const filtro = {};
    if (req.query.estatus) filtro.estatus = req.query.estatus;
    if (req.query.proveedorId) filtro.proveedorId = req.query.proveedorId;

    const ordenes = await OrdenCompra.find(filtro)
      .populate('proveedorId', 'nombre telefono categoria')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ ok: true, ordenes });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'Error al obtener órdenes de compra' });
  }
});

app.post('/api/ordenes-compra', requireAuth, async (req, res) => {
  try {
    const {
      proveedorId,
      gruposIncluidos = [],
      fechaPromesaEntrega,
      fechaGraduacionMasProxima,
      items = [],
      notas = ''
    } = req.body;

    if (!proveedorId || !mongoose.Types.ObjectId.isValid(String(proveedorId))) {
      return res.status(400).json({ ok: false, error: 'Asigna un proveedor válido a este bloque antes de guardar.' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'Debe haber al menos un artículo con cantidad mayor a 0.' });
    }

    // Reemplazar automáticamente órdenes previas en estado "pendiente" y sin pago ($0) del mismo proveedor y grupo(s)
    if (Array.isArray(gruposIncluidos) && gruposIncluidos.length > 0) {
      const previasPendientes = await OrdenCompra.find({
        proveedorId,
        estatus: { $in: ['borrador', 'pendiente'] }, $or: [{ totalPagado: { $exists: false } }, { totalPagado: { $lte: 0 } }]
      }).lean();
      const setNuevos = new Set(gruposIncluidos.map(g => String(g || '').trim().toLowerCase()).filter(Boolean));
      const idsABorrar = previasPendientes
        .filter(prev => {
          const arrPrev = Array.isArray(prev.gruposIncluidos) ? prev.gruposIncluidos : [];
          if (arrPrev.length !== setNuevos.size) return false;
          return arrPrev.every(g => setNuevos.has(String(g || '').trim().toLowerCase()));
        })
        .map(prev => prev._id);
      if (idsABorrar.length > 0) {
        await OrdenCompra.deleteMany({ _id: { $in: idsABorrar } });
      }
    }

    const anio = new Date().getFullYear();
    const conteo = await OrdenCompra.countDocuments();
    const sufijo = Math.floor(10 + Math.random() * 90);
    const folio = `OC-${anio}-${String(conteo + 1).padStart(3, '0')}-${sufijo}`;

    const itemsLimpios = [];
    for (const rawItem of items) {
      const cantPed = Math.max(1, Number(rawItem.cantidadPedida) || 0);
      const costoU = Math.max(0, Number(rawItem.costoUnitario) || 0);
      const item = {
        insumoId: (rawItem.insumoId && mongoose.Types.ObjectId.isValid(String(rawItem.insumoId))) ? rawItem.insumoId : null,
        categoria: rawItem.categoria || 'marco',
        nombreInterno: String(rawItem.nombreInterno || rawItem.nombreProveedor || 'Artículo').trim(),
        nombreProveedor: String(rawItem.nombreProveedor || rawItem.nombreInterno || 'Artículo').trim(),
        colorProveedor: String(rawItem.colorProveedor || '').trim(),
        tamanoOTalla: String(rawItem.tamanoOTalla || 'ESTANDAR').trim(),
        cantidadRequerida: Math.max(1, Number(rawItem.cantidadRequerida) || cantPed),
        stockUsado: Math.max(0, Number(rawItem.stockUsado) || 0),
        cantidadPedida: cantPed,
        costoUnitario: costoU,
        subtotal: Number((cantPed * costoU).toFixed(2))
      };

      if (rawItem.guardarAlias === true) {
        let insumo = item.insumoId ? await CatalogoInsumo.findById(item.insumoId) : null;
        if (!insumo) {
          insumo = await CatalogoInsumo.findOne({
            categoria: item.categoria,
            modeloInterno: new RegExp(`^${item.nombreInterno.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
            tamanoOTalla: new RegExp(`^${item.tamanoOTalla.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
          });
        }

        if (!insumo) {
          insumo = new CatalogoInsumo({
            categoria: item.categoria,
            modeloInterno: item.nombreInterno,
            tamanoOTalla: item.tamanoOTalla,
            equivalencias: []
          });
        }

        const idx = insumo.equivalencias.findIndex(
          e => String(e.proveedorId) === String(proveedorId)
        );
        if (idx >= 0) {
          insumo.equivalencias[idx].nombreProveedor = item.nombreProveedor;
          insumo.equivalencias[idx].colorProveedor = item.colorProveedor;
          insumo.equivalencias[idx].costoUnitario = item.costoUnitario;
        } else {
          insumo.equivalencias.push({
            proveedorId,
            nombreProveedor: item.nombreProveedor,
            colorProveedor: item.colorProveedor,
            costoUnitario: item.costoUnitario
          });
        }
        await insumo.save();
        item.insumoId = insumo._id;
      }

      if (item.insumoId && item.stockUsado > 0) {
        await CatalogoInsumo.findByIdAndUpdate(item.insumoId, {
          $inc: { stockDisponible: -Math.abs(item.stockUsado) }
        });
      }

      itemsLimpios.push(item);
    }

    // Evitar duplicados al recalcular orden del mismo proveedor y grupo(s)
    if (!req.body?.forzarNueva && req.body?.proveedorId) {
      const grpsNormNuevos = (Array.isArray(req.body.gruposIncluidos) ? req.body.gruposIncluidos : [])
        .map((g) => String(g || '').trim().toLowerCase())
        .filter(Boolean)
        .sort()
        .join('|');
      const prevActivas = await OrdenCompra.find({ proveedorId: req.body.proveedorId, estatus: { $ne: 'cancelado' } });
      let abonoPrevio = 0;
      for (const prev of prevActivas) {
        const grpsPrev = (Array.isArray(prev.gruposIncluidos) ? prev.gruposIncluidos : [])
          .map((g) => String(g || '').trim().toLowerCase())
          .filter(Boolean)
          .sort()
          .join('|');
        if (grpsPrev === grpsNormNuevos) {
          abonoPrevio += Number(prev.montoPagado) || 0;
          prev.estatus = 'cancelado';
          prev.notas = ((prev.notas || '') + ' [Reemplazada por recálculo]').trim();
          await prev.save();
        }
      }
      if (abonoPrevio > 0) {
        req.body.montoPagado = (Number(req.body.montoPagado) || 0) + abonoPrevio;
      }
    }
    const nuevaOrden = new OrdenCompra({
      folio,
      proveedorId,
      gruposIncluidos,
      fechaPromesaEntrega: fechaPromesaEntrega ? new Date(fechaPromesaEntrega) : undefined,
      fechaGraduacionMasProxima: fechaGraduacionMasProxima ? new Date(fechaGraduacionMasProxima) : undefined,
      items: itemsLimpios,
      notas
    });

    await nuevaOrden.save();
    res.status(201).json({ ok: true, orden: nuevaOrden });
  } catch (err) {
    console.error('Error al guardar orden de compra:', err);
    res.status(400).json({ ok: false, error: err.message || 'Error al guardar orden de compra' });
  }
});

app.patch('/api/ordenes-compra/:id/estatus', requireAuth, async (req, res) => {
  try {
    const { estatus, fechaPromesaEntrega, notas } = req.body;
    const orden = await OrdenCompra.findById(req.params.id);
    if (!orden) return res.status(404).json({ ok: false, error: 'Orden no encontrada' });

    if (estatus) orden.estatus = estatus;
    if (fechaPromesaEntrega) orden.fechaPromesaEntrega = new Date(fechaPromesaEntrega);
    if (notas !== undefined) orden.notas = notas;

    await orden.save();
    res.json({ ok: true, orden });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/ordenes-compra/:id/pagos', requireAuth, async (req, res) => {
  try {
    const { monto, metodo, referencia, nota, fecha, registrarEnEgresos = true } = req.body;
    const orden = await OrdenCompra.findById(req.params.id).populate('proveedorId', 'nombre');
    if (!orden) return res.status(404).json({ ok: false, error: 'Orden no encontrada' });

    const montoNum = Number(monto) || 0;
    if (montoNum <= 0) {
      return res.status(400).json({ ok: false, error: 'El monto debe ser mayor a 0' });
    }
    if (montoNum > orden.saldoPendiente) {
      return res.status(400).json({
        ok: false,
        error: `El pago ($${montoNum}) supera el saldo pendiente ($${orden.saldoPendiente})`
      });
    }

    const fechaPago = fecha ? new Date(fecha) : new Date();
    orden.pagos.push({
      monto: montoNum,
      metodo: metodo || 'transferencia',
      referencia: referencia || '',
      nota: nota || '',
      fecha: fechaPago
    });

    await orden.save();

    if (registrarEnEgresos) {
      const nombreProv = orden.proveedorId?.nombre || 'Proveedor';
      await Egreso.create({
        concepto: `Pago Orden ${orden.folio} - ${nombreProv}${nota ? ` (${nota})` : ''}`,
        monto: montoNum,
        categoria: 'Proveedores',
        fecha: fechaPago,
        grupoNombre: (orden.gruposIncluidos || []).join(', '),
        notas: `Ref: ${referencia || 'N/A'} | Método: ${metodo || 'transferencia'}`
      });
      await sincronizarMemoriaDesdeBD();
    }

    res.json({ ok: true, orden });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Generar PDF limpio de la Orden de Compra por Proveedor
app.get('/api/ordenes-compra/:id/pdf', requireAuth, async (req, res) => {
  try {
    const orden = await OrdenCompra.findById(req.params.id).populate('proveedorId', 'nombre telefono').lean();
    if (!orden) return res.status(404).send('Orden de compra no encontrada');

    const provSlug = String(orden.proveedorId?.nombre || 'Proveedor').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const disp = req.query.download === '1' ? 'attachment' : 'inline';

    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disp}; filename="Pedido_${orden.folio}_${provSlug}.pdf"`);
    doc.pipe(res);

    doc.fillColor('#1e3a8a').fontSize(20).text('AB GRADUACIONES', { align: 'left' });
    doc.fillColor('#3b82f6').fontSize(11).text(`ORDEN DE PRODUCCIÓN / PEDIDO: ${orden.folio}`, { align: 'left' });
    doc.moveDown(0.5);

    doc.fillColor('#0f172a').fontSize(10);
    doc.text(`Proveedor: ${orden.proveedorId?.nombre || 'Proveedor'}`);
    if (orden.proveedorId?.telefono) doc.text(`Teléfono: ${orden.proveedorId.telefono}`);
    if (Array.isArray(orden.gruposIncluidos) && orden.gruposIncluidos.length > 0) {
      doc.text(`Grupo(s): ${orden.gruposIncluidos.join(', ')}`);
    }
    doc.text(`Fecha de pedido: ${new Date(orden.fechaPedido).toLocaleDateString('es-MX')}`);
    if (orden.fechaPromesaEntrega) {
      doc.text(`Fecha requerida de entrega: ${new Date(orden.fechaPromesaEntrega).toLocaleDateString('es-MX')}`);
    }
    doc.moveDown();

    let y = doc.y;
    doc.rect(40, y, 515, 22).fill('#1e3a8a');
    doc.fillColor('#ffffff').fontSize(9);
    doc.text('CANT.', 46, y + 7, { width: 40 });
    doc.text('TAMAÑO / TALLA', 90, y + 7, { width: 95 });
    doc.text('MODELO (PROVEEDOR)', 190, y + 7, { width: 155 });
    doc.text('COLOR', 350, y + 7, { width: 85 });
    doc.text('P. UNIT', 438, y + 7, { width: 55, align: 'right' });
    doc.text('SUBTOTAL', 495, y + 7, { width: 55, align: 'right' });

    y += 26;
    doc.fillColor('#0f172a').fontSize(9);

    for (const item of orden.items) {
      if (y > 740) {
        doc.addPage();
        y = 40;
      }
      doc.text(String(item.cantidadPedida), 46, y, { width: 40 });
      doc.text(String(item.tamanoOTalla || ''), 90, y, { width: 95 });
      doc.text(String(item.nombreProveedor || '').replace(/\s*\((?:Con\s+Escultura|Con\s+Placa)\)/gi, '').trim(), 190, y, { width: 155 });
      doc.text(String(item.colorProveedor || '-'), 350, y, { width: 85 });
      doc.text(`$${Number(item.costoUnitario || 0).toLocaleString()}`, 438, y, { width: 55, align: 'right' });
      doc.text(`$${Number(item.subtotal || 0).toLocaleString()}`, 495, y, { width: 55, align: 'right' });

      y += 22;
      doc.moveTo(40, y - 4).lineTo(555, y - 4).strokeColor('#e2e8f0').stroke();
    }

    doc.moveDown(1.5);
    const totalPiezas = orden.items.reduce((acc, it) => acc + (Number(it.cantidadPedida) || 0), 0);
    doc.fillColor('#0f172a').fontSize(11).text(`Total de piezas: ${totalPiezas}`, 40);
    doc.fontSize(12).text(`Total del pedido: $${Number(orden.totalOrden || 0).toLocaleString()} MXN`, { align: 'right' });
    doc.fillColor('#15803d').fontSize(10).text(`Anticipo / Pagado: $${Number(orden.totalPagado || 0).toLocaleString()} MXN`, { align: 'right' });
    doc.fillColor('#b45309').fontSize(11).text(`Saldo pendiente: $${Number(orden.saldoPendiente || 0).toLocaleString()} MXN`, { align: 'right' });

    if (orden.notas) {
      doc.moveDown();
      doc.fillColor('#334155').fontSize(9).text(`Notas: ${orden.notas}`, 40);
    }

    doc.end();
  } catch (err) {
    res.status(500).send('Error al generar PDF de orden de compra');
  }
});

app.delete('/api/ordenes-compra/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await OrdenCompra.findByIdAndDelete(req.params.id);
    res.json({ ok: true, mensaje: 'Orden de compra eliminada' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ==========================================

// ==========================================
// RESUMEN DE RENTABILIDAD Y EGRESOS POR GRUPO / PROVEEDOR (DASHBOARD)
// ==========================================
app.get('/api/rentabilidad-grupos', requireAuth, async (req, res) => {
  try {
    await limpiarOrdenesSiGrupoVacio();
    const normClave = (txt) => String(txt || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

    const fmtFechaMX = (d) => {
      if (!d) return '';
      try {
        const dt = new Date(d);
        if (isNaN(dt.getTime())) return String(d).slice(0, 10);
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: 'America/Mexico_City',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(dt);
      } catch (e) {
        return String(d).slice(0, 10);
      }
    };

    const buscarModelo = (nombres, camposClave) => {
      for (const n of nombres) {
        if (mongoose.models[n]) return mongoose.models[n];
      }
      const todos = Object.values(mongoose.models);
      for (const m of todos) {
        if (m && m.schema && camposClave.every((c) => Boolean(m.schema.path(c)))) return m;
      }
      return null;
    };

    const M_Grupo = buscarModelo(['Grupo'], ['nombre', 'carrera']);
    const M_Cuenta = buscarModelo(['Cuenta'], ['alumno', 'paquete', 'pagos']);
    const M_Orden = buscarModelo(['OrdenCompra', 'Orden'], ['totalOrden', 'proveedorId']);
    const M_Egreso = buscarModelo(['Egreso', 'Gasto'], ['concepto', 'monto']);
    const M_Proveedor = buscarModelo(['Proveedor'], ['nombre', 'categoria']);
    const M_Datos = buscarModelo(['Datos', 'Dato'], ['saldos']);

    const qGrupos = M_Grupo ? M_Grupo.find({}).sort({ createdAt: 1 }).lean().catch(() => []) : Promise.resolve([]);
    const qCuentas = M_Cuenta ? M_Cuenta.find({}).lean().catch(() => []) : Promise.resolve([]);
    const qOrdenes = M_Orden
      ? (M_Orden.schema.path('proveedorId')
          ? M_Orden.find({ estatus: { $ne: 'cancelado' } }).populate('proveedorId', 'nombre categoria').lean().catch(() => M_Orden.find({}).lean().catch(() => []))
          : M_Orden.find({ estatus: { $ne: 'cancelado' } }).lean().catch(() => []))
      : Promise.resolve([]);
    const qEgresos = M_Egreso ? M_Egreso.find({}).lean().catch(() => []) : Promise.resolve([]);
    const qProveedores = M_Proveedor ? M_Proveedor.find({}).sort({ nombre: 1 }).lean().catch(() => []) : Promise.resolve([]);
    const qDatos = M_Datos ? M_Datos.findOne({}).lean().catch(() => null) : Promise.resolve(null);

    const [gruposRaw, cuentasRaw, ordenesRaw, egresosRaw, proveedoresRaw, datosDoc] = await Promise.all([
      qGrupos, qCuentas, qOrdenes, qEgresos, qProveedores, qDatos
    ]);

    const gruposBD = (Array.isArray(gruposRaw) && gruposRaw.length)
      ? gruposRaw.filter((g) => g.activo !== false)
      : (datosDoc && Array.isArray(datosDoc.grupos) ? datosDoc.grupos : []);

    const idsGruposActivos = new Set(gruposBD.map((g) => String(g._id || g.id)).filter(Boolean));
    const nombresGruposActivos = new Set(gruposBD.map((g) => normClave(g.nombre)).filter(Boolean));

    const perteneceAGrupoActivo = (item, permitirSinGrupo) => {
      if (!item || typeof item !== "object") return false;
      const gid = String(item.grupoId || "").trim();
      const gnom = normClave(item.grupoNombre || item.escuela || "");
      const arrGrps = Array.isArray(item.grupos) ? item.grupos : [];
      const arrInc = Array.isArray(item.gruposIncluidos) ? item.gruposIncluidos : [];
      const arrItems = Array.isArray(item.items) ? item.items : [];

      if (arrInc.length > 0) {
        const matchInc = arrInc.some((ref) => {
          const s = String(ref || "").trim();
          const n = normClave(s);
          if (!n) return false;
          if (n === "todos los grupos") return idsGruposActivos.size > 0;
          return idsGruposActivos.has(s) || nombresGruposActivos.has(n);
        });
        if (matchInc) return true;
      }
      if (arrGrps.length > 0) {
        return arrGrps.some((gr) => {
          const idSub = String(gr.grupoId || gr._id || gr.id || "").trim();
          const nomSub = normClave(gr.nombre || gr.grupoNombre || "");
          return (idSub && idsGruposActivos.has(idSub)) || (nomSub && nombresGruposActivos.has(nomSub));
        });
      }
      if (arrItems.length > 0) {
        const matchItem = arrItems.some((it) => {
          const idIt = String(it.grupoId || "").trim();
          const nomIt = normClave(it.grupoNombre || it.grupo || "");
          return (idIt && idsGruposActivos.has(idIt)) || (nomIt && nombresGruposActivos.has(nomIt));
        });
        if (matchItem) return true;
      }
      if (!gid && !gnom && arrInc.length === 0) return Boolean(permitirSinGrupo);
      if (gid && idsGruposActivos.has(gid)) return true;
      if (gnom && nombresGruposActivos.has(gnom)) return true;
      return false;
    };

    const cuentasBD = ((Array.isArray(cuentasRaw) && cuentasRaw.length)
      ? cuentasRaw
      : (datosDoc && Array.isArray(datosDoc.saldos) ? datosDoc.saldos : []))
      .filter((c) => perteneceAGrupoActivo(c, false));

    const ordenesBD = ((Array.isArray(ordenesRaw) && ordenesRaw.length)
      ? ordenesRaw.filter((o) => String(o.estatus || '').toLowerCase() !== 'cancelado')
      : (datosDoc && Array.isArray(datosDoc.ordenes) ? datosDoc.ordenes.filter((o) => String(o.estatus || '').toLowerCase() !== 'cancelado') : []))
      .filter((o) => perteneceAGrupoActivo(o, false));

    const egresosBD = ((Array.isArray(egresosRaw) && egresosRaw.length)
      ? egresosRaw
      : (datosDoc && Array.isArray(datosDoc.egresos) ? datosDoc.egresos : []))
      .filter((e) => perteneceAGrupoActivo(e, true));

    const ORDEN_PROVEEDORES = [
      'd luxe',
      'aluram',
      'tomas',
      'zacarias',
      'insumos para armado de marcos',
      'impresion de fotografias',
      'gastos por calendas'
    ];
    const pesoProveedor = (nom) => {
      const n = normClave(nom);
      const idx = ORDEN_PROVEEDORES.findIndex((k) => n.includes(k));
      return idx === -1 ? 99 : idx;
    };
    const listaProveedores = (Array.isArray(proveedoresRaw) ? proveedoresRaw : [])
      .filter((p) => p.activo !== false)
      .filter((p) => !normClave(p.nombre).includes('accesorios y personalizados'))
      .map((p) => ({
        id: String(p._id || p.id || ('NOM_' + normClave(p.nombre))),
        nombre: p.nombre || 'Proveedor',
        categoria: p.categoria || 'general'
      }))
      .sort((a, b) => pesoProveedor(a.nombre) - pesoProveedor(b.nombre));

    const mapaGrupos = new Map();
    const asegurarGrupo = (key, nombre, meta = {}) => {
      if (!mapaGrupos.has(key)) {
        mapaGrupos.set(key, {
          id: key,
          nombre,
          institucion: meta.institucion || '',
          carrera: meta.carrera || '',
          alumnos: 0,
          contratado: 0,
          cobrado: 0,
          porCobrar: 0,
          marcos: 0,
          insumos: 0,
          evento: 0,
          egresosDirectos: 0,
          costoTotal: 0,
          pagadoProveedores: 0,
          utilidadNeta: 0,
          utilidadProyectada: 0,
          margenPct: 0,
          proveedoresTotal: {},
          proveedoresPagado: {},
          esGeneral: Boolean(meta.esGeneral)
        });
      }
      return mapaGrupos.get(key);
    };

    for (const g of gruposBD) {
      const nomG = typeof g === 'string' ? g : (g.nombre || '');
      if (!nomG) continue;
      const idG = (g && (g._id || g.id)) ? String(g._id || g.id) : ('NOM_' + normClave(nomG));
      asegurarGrupo(idG, nomG, {
        institucion: g.institucion || '',
        carrera: g.carrera || ''
      });
    }

    const resolverGrupoCuenta = (cta) => {
      if (cta.grupoId) {
        const gid = String(cta.grupoId);
        if (mapaGrupos.has(gid)) return mapaGrupos.get(gid);
      }
      const gRaw = cta.grupoNombre || cta.grupo || '';
      const gNorm = normClave(gRaw);
      if (gNorm) {
        for (const item of mapaGrupos.values()) {
          if (!item.esGeneral && normClave(item.nombre) === gNorm) return item;
        }
        return asegurarGrupo('NOM_' + gNorm, String(gRaw).trim());
      }
      return asegurarGrupo('SIN_GRUPO', 'Sin grupo asignado', { esGeneral: true });
    };

    for (const cta of cuentasBD) {
      const grp = resolverGrupoCuenta(cta);
      const monto = Number(cta.monto) || 0;
      const pagosArr = Array.isArray(cta.pagos) ? cta.pagos : [];
      const pagado = pagosArr.reduce((acc, v) => acc + (Number(v) || 0), 0);

      grp.alumnos += 1;
      grp.contratado += monto;
      grp.cobrado += pagado;
      grp.porCobrar += Math.max(0, monto - pagado);
    }

    const clasificarOrden = (ord) => {
      const provNom = (ord.proveedorId && ord.proveedorId.nombre) || ord.proveedorNombre || '';
      const provNorm = normClave(provNom);
      const totalOrd = Number(ord.totalOrden) || 0;

      if (provNorm.includes('calenda') || provNorm.includes('cena') || provNorm.includes('after') || provNorm.includes('evento')) {
        return { marcos: 0, insumos: 0, evento: totalOrd };
      }
      if (provNorm.includes('insumo') || provNorm.includes('accesorio') || provNorm.includes('personalizado')) {
        return { marcos: 0, insumos: totalOrd, evento: 0 };
      }
      if (provNorm.includes('luxe') || provNorm.includes('aluram') || provNorm.includes('tomas') || provNorm.includes('zacarias')) {
        return { marcos: totalOrd, insumos: 0, evento: 0 };
      }

      let m = 0, ins = 0, ev = 0;
      for (const it of (ord.items || [])) {
        const sub = Number(it.subtotal) || 0;
        const cat = normClave(it.categoria);
        const nom = normClave(it.nombreInterno);
        if (cat === 'marco' || cat === 'diploma') m += sub;
        else if (/calenda|after|cena|charola|barrica|banda|fianza|basura|policia|ambulancia/.test(nom)) ev += sub;
        else ins += sub;
      }
      return { marcos: m, insumos: ins, evento: ev };
    };

    const ordenesResumen = [];

    for (const ord of ordenesBD) {
      const desglose = clasificarOrden(ord);
      const provNomStr = (ord.proveedorId && ord.proveedorId.nombre) || ord.proveedorNombre || 'Proveedor';
      const provNormCheck = normClave(provNomStr);
      if (provNormCheck.includes('accesorios y personalizados')) continue;
      const provIdStr = (ord.proveedorId && ord.proveedorId._id)
        ? String(ord.proveedorId._id)
        : (ord.proveedorId && typeof ord.proveedorId === 'string' ? ord.proveedorId : ('NOM_' + normClave(provNomStr)));
      const totalOrd = Number(ord.totalOrden) || 0;
      const pagadoOrd = Number(ord.montoPagado) || 0;
      const fechaOrd = fmtFechaMX(ord.fechaOrden || ord.fecha || ord.createdAt || ord.updatedAt);

      if (!listaProveedores.some((p) => p.id === provIdStr || normClave(p.nombre) === normClave(provNomStr))) {
        listaProveedores.push({ id: provIdStr, nombre: provNomStr, categoria: 'general' });
      }
      const provMatch = listaProveedores.find((p) => p.id === provIdStr || normClave(p.nombre) === normClave(provNomStr));
      const keyProvFinal = provMatch ? provMatch.id : provIdStr;

      const incluidos = Array.isArray(ord.gruposIncluidos) ? ord.gruposIncluidos : [];
      const destinos = [];

      for (const ref of incluidos) {
        const refStr = String(ref || '').trim();
        const refNorm = normClave(refStr);
        if (!refNorm || refNorm === 'todos los grupos') continue;

        let encontrado = mapaGrupos.has(refStr) ? mapaGrupos.get(refStr) : null;
        if (!encontrado) {
          for (const item of mapaGrupos.values()) {
            if (!item.esGeneral && normClave(item.nombre) === refNorm) {
              encontrado = item;
              break;
            }
          }
        }
        if (!encontrado) {
          encontrado = asegurarGrupo('NOM_' + refNorm, refStr);
        }
        if (!destinos.includes(encontrado)) destinos.push(encontrado);
      }

      ordenesResumen.push({
        id: String(ord._id || ord.id || ''),
        folio: ord.folio || '',
        fecha: fechaOrd,
        proveedorId: keyProvFinal,
        proveedorNombre: provNomStr,
        grupos: destinos.map((d) => d.nombre),
        totalOrden: totalOrd,
        montoPagado: pagadoOrd,
        saldoPendiente: Math.max(0, totalOrd - pagadoOrd),
        estatus: ord.estatus || 'pendiente'
      });

      const aplicarA = (g, factor) => {
        g.marcos += desglose.marcos * factor;
        g.insumos += desglose.insumos * factor;
        g.evento += desglose.evento * factor;
        g.pagadoProveedores += pagadoOrd * factor;
        g.proveedoresTotal[keyProvFinal] = (g.proveedoresTotal[keyProvFinal] || 0) + (totalOrd * factor);
        g.proveedoresPagado[keyProvFinal] = (g.proveedoresPagado[keyProvFinal] || 0) + (pagadoOrd * factor);
      };

      if (destinos.length === 0) {
        const gen = asegurarGrupo('GENERALES', 'Generales / Todos los grupos', { esGeneral: true });
        aplicarA(gen, 1);
      } else if (destinos.length === 1) {
        aplicarA(destinos[0], 1);
      } else {
        const totalAluDest = destinos.reduce((acc, g) => acc + g.alumnos, 0);
        for (const g of destinos) {
          const factor = totalAluDest > 0 ? (g.alumnos / totalAluDest) : (1 / destinos.length);
          aplicarA(g, factor);
        }
      }
    }

    for (const eg of egresosBD) {
      const catNorm = normClave(eg.categoria);
      const conNorm = normClave(eg.concepto);
      if (catNorm === 'proveedores' || conNorm.startsWith('pago orden ') || conNorm.startsWith('abono orden ')) continue;

      const montoEg = Number(eg.monto) || 0;
      let grpDest = null;
      if (eg.grupoId && mapaGrupos.has(String(eg.grupoId))) {
        grpDest = mapaGrupos.get(String(eg.grupoId));
      } else if (eg.grupoNombre || eg.grupo) {
        const egNorm = normClave(eg.grupoNombre || eg.grupo);
        for (const item of mapaGrupos.values()) {
          if (!item.esGeneral && normClave(item.nombre) === egNorm) {
            grpDest = item;
            break;
          }
        }
      }
      if (!grpDest) {
        grpDest = asegurarGrupo('GENERALES', 'Generales / Todos los grupos', { esGeneral: true });
      }
      grpDest.evento += montoEg;
      grpDest.egresosDirectos += montoEg;
    }

    const grupos = Array.from(mapaGrupos.values()).map((g) => {
      g.marcos = Number(g.marcos.toFixed(2));
      g.insumos = Number(g.insumos.toFixed(2));
      g.evento = Number(g.evento.toFixed(2));
      g.egresosDirectos = Number(g.egresosDirectos.toFixed(2));
      g.pagadoProveedores = Number(g.pagadoProveedores.toFixed(2));
      g.costoTotal = Number((g.marcos + g.insumos + g.evento).toFixed(2));
      g.utilidadNeta = Number((g.cobrado - g.costoTotal).toFixed(2));
      g.utilidadProyectada = Number((g.contratado - g.costoTotal).toFixed(2));
      g.margenPct = g.cobrado > 0 ? Number(((g.utilidadNeta / g.cobrado) * 100).toFixed(1)) : 0;
      Object.keys(g.proveedoresTotal).forEach((pid) => {
        g.proveedoresTotal[pid] = Number(g.proveedoresTotal[pid].toFixed(2));
      });
      Object.keys(g.proveedoresPagado).forEach((pid) => {
        g.proveedoresPagado[pid] = Number(g.proveedoresPagado[pid].toFixed(2));
      });
      return g;
    });

    const totales = grupos.reduce((acc, g) => {
      acc.alumnos += g.alumnos;
      acc.contratado += g.contratado;
      acc.cobrado += g.cobrado;
      acc.porCobrar += g.porCobrar;
      acc.marcos += g.marcos;
      acc.insumos += g.insumos;
      acc.evento += g.evento;
      acc.egresosDirectos += g.egresosDirectos;
      acc.pagadoProveedores += g.pagadoProveedores;
      acc.costoTotal += g.costoTotal;
      acc.utilidadNeta += g.utilidadNeta;
      acc.utilidadProyectada += g.utilidadProyectada;
      Object.keys(g.proveedoresTotal).forEach((pid) => {
        acc.proveedoresTotal[pid] = (acc.proveedoresTotal[pid] || 0) + g.proveedoresTotal[pid];
      });
      Object.keys(g.proveedoresPagado).forEach((pid) => {
        acc.proveedoresPagado[pid] = (acc.proveedoresPagado[pid] || 0) + g.proveedoresPagado[pid];
      });
      return acc;
    }, {
      alumnos: 0, contratado: 0, cobrado: 0, porCobrar: 0,
      marcos: 0, insumos: 0, evento: 0, egresosDirectos: 0, pagadoProveedores: 0,
      costoTotal: 0, utilidadNeta: 0, utilidadProyectada: 0, margenPct: 0,
      proveedoresTotal: {}, proveedoresPagado: {}
    });

    totales.margenPct = totales.cobrado > 0
      ? Number(((totales.utilidadNeta / totales.cobrado) * 100).toFixed(1))
      : 0;

        const ORDEN_OFICIAL_6 = [
      'd luxe',
      'aluram',
      'tomas',
      'zacarias',
      'insumos para armado de marcos',
      'impresion de fotografias',
      'gastos por calendas'
    ];
    const esOficial6 = (nom) => {
      const n = normClave(nom);
      if (!n || n.includes('accesorios y personalizados')) return false;
      return ORDEN_OFICIAL_6.some((k) => n.includes(k));
    };
    const pesoOficial6 = (nom) => {
      const n = normClave(nom);
      const idx = ORDEN_OFICIAL_6.findIndex((k) => n.includes(k));
      return idx === -1 ? 99 : idx;
    };
    const proveedoresFiltrados6 = (Array.isArray(listaProveedores) ? listaProveedores : [])
      .filter((p) => esOficial6(p.nombre))
      .sort((a, b) => pesoOficial6(a.nombre) - pesoOficial6(b.nombre));

    res.json({ ok: true, grupos, totales, proveedores: proveedoresFiltrados6, ordenes: ordenesResumen });
  } catch (err) {
    console.error('Error en /api/rentabilidad-grupos:', err.message);
    res.status(500).json({ ok: false, error: err.message || 'Error al calcular rentabilidad y egresos por grupo' });
  }
});

// ACTUALIZAR PRENDAS Y CASCO POR ALUMNO (EDITAR ALUMNO / SALDO)
// ==========================================
app.patch('/api/alumnos/prendas', requireAuth, async (req, res) => {
  try {
    const {
      saldoId = '',
      alumno = '',
      grupo = '',
      tipoPrenda = 'Camisa Personalizada',
      incluyeCamisa = false,
      tallaCamisa = '',
      incluyeBata = false,
      tallaBata = '',
      incluyePlayera = false,
      tallaPlayera = '',
      incluyeCasco = false,
      tallaCasco = '',
      extraFotoAgradecimiento = false,
      precioFotoAgradecimiento = 0,
      extraDiplomaMarco = false,
      precioDiplomaMarco = 0
    } = req.body || {};

    const nomClean = String(alumno || '').trim();
    const grpClean = String(grupo || '').trim();
    if (!nomClean && !saldoId) {
      return res.status(400).json({ ok: false, error: 'Falta identificador del alumno' });
    }

    const updateFields = {
      tipoPrenda,
      incluyeCamisa: Boolean(incluyeCamisa),
      tallaCamisa: incluyeCamisa ? String(tallaCamisa || '') : '',
      incluyeBata: Boolean(incluyeBata),
      tallaBata: incluyeBata ? String(tallaBata || '') : '',
      incluyePlayera: Boolean(incluyePlayera),
      tallaPlayera: incluyePlayera ? String(tallaPlayera || '') : '',
      incluyeCasco: Boolean(incluyeCasco),
      tallaCasco: incluyeCasco ? String(tallaCasco || 'ESTANDAR') : '',
      extraFotoAgradecimiento: Boolean(extraFotoAgradecimiento),
      precioFotoAgradecimiento: extraFotoAgradecimiento ? (Number(precioFotoAgradecimiento) || 0) : 0,
      extraDiplomaMarco: Boolean(extraDiplomaMarco),
      precioDiplomaMarco: extraDiplomaMarco ? (Number(precioDiplomaMarco) || 0) : 0
    };

    const todasCuentas = await Cuenta.find({}, { _id: 1, alumno: 1, grupoNombre: 1 }).lean();
    const idsActualizar = todasCuentas
      .filter((c) => {
        if (saldoId && String(c._id) === String(saldoId)) return true;
        const matchNom = nomClean && String(c.alumno || '').trim().toLowerCase() === nomClean.toLowerCase();
        if (!matchNom) return false;
        if (grpClean && c.grupoNombre) {
          return String(c.grupoNombre).trim().toLowerCase() === grpClean.toLowerCase();
        }
        return true;
      })
      .map((c) => c._id);

    if (idsActualizar.length > 0) {
      const cuentasPrev = await Cuenta.find({ _id: { $in: idsActualizar } }).lean();
      for (const cp of cuentasPrev) {
        const prevExtras = (cp.extraFotoAgradecimiento ? (Number(cp.precioFotoAgradecimiento) || 0) : 0) + (cp.extraDiplomaMarco ? (Number(cp.precioDiplomaMarco) || 0) : 0);
        const newExtras = updateFields.precioFotoAgradecimiento + updateFields.precioDiplomaMarco;
        const diffExtras = newExtras - prevExtras;
        const montoYaIncluyeExtras = Boolean(req.body && req.body.montoIncluyeExtras);
        const nuevoMonto = montoYaIncluyeExtras ? Math.max(0, Number(cp.monto) || 0) : Math.max(0, (Number(cp.monto) || 0) + diffExtras);
        await Cuenta.updateOne({ _id: cp._id }, { $set: { ...updateFields, monto: nuevoMonto } });
      }
    }

    const datosDoc = await Datos.findOne();
    if (datosDoc && Array.isArray(datosDoc.saldos)) {
      let huboCambio = false;
      datosDoc.saldos = datosDoc.saldos.map((item) => {
        const matchId = saldoId && String(item.id || '') === String(saldoId);
        const matchNom = nomClean && String(item.alumno || '').trim().toLowerCase() === nomClean.toLowerCase();
        if (matchId || matchNom) {
          huboCambio = true;
          const prevExtrasItem = (item.extraFotoAgradecimiento ? (Number(item.precioFotoAgradecimiento) || 0) : 0) + (item.extraDiplomaMarco ? (Number(item.precioDiplomaMarco) || 0) : 0);
          const newExtrasItem = updateFields.precioFotoAgradecimiento + updateFields.precioDiplomaMarco;
          const diffItem = newExtrasItem - prevExtrasItem;
          const nuevoMontoItem = Math.max(0, (Number(item.monto) || 0) + diffItem);
          return { ...item, ...updateFields, monto: nuevoMontoItem };
        }
        return item;
      });
      if (huboCambio) {
        datosDoc.markModified('saldos');
        await datosDoc.save();
      }
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('Error en PATCH /api/alumnos/prendas:', err.message);
    res.status(500).json({ ok: false, error: 'Error al guardar prendas del alumno' });
  }
});

app.get('/logo.png', (req, res) => {
  const posiblesRutasLogo = [
    path.join(process.cwd(), 'public', 'logo.png'),
    path.join(__dirname, 'public', 'logo.png'),
    path.join(__dirname, '..', 'public', 'logo.png'),
    path.join(__dirname, 'logo.png')
  ];

  for (const ruta of posiblesRutasLogo) {
    if (fs.existsSync(ruta)) {
      return res.sendFile(ruta);
    }
  }
  res.status(404).send('Logo no encontrado');
});

app.use(express.static(path.join(process.cwd(), 'public'), { index: false }));
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

const entregarIndex = (res) => {
  const posiblesRutas = [
    path.join(process.cwd(), 'public', 'index.html'),
    path.join(__dirname, 'public', 'index.html'),
    path.join(__dirname, '..', 'public', 'index.html'),
    path.join(__dirname, 'index.html')
  ];

  for (const ruta of posiblesRutas) {
    if (fs.existsSync(ruta)) {
      return res.sendFile(ruta);
    }
  }

  res.status(500).send('Error: no se encontró index.html');
};

app.get('/api/logout', (req, res) => {
  res.setHeader('Clear-Site-Data', '"cache", "cookies", "storage"');
  res.setHeader('WWW-Authenticate', 'Basic realm="Panel de Administrador", charset="UTF-8"');
  res.status(401).send(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>Sesión Cerrada</title>
      <script>
        try { sessionStorage.clear(); } catch(e){}
        window.location.replace('/pago');
      </script>
    </head>
    <body style="background:#0f172a; color:#fff; font-family:sans-serif; text-align:center; padding-top:60px;">
      <h2>🔒 Sesión cerrada correctamente</h2>
      <p>Credenciales invalidadas. Redirigiendo...</p>
    </body>
    </html>
  `);
});

app.get(['/', '/pago', '/portal'], (req, res) => {
  entregarIndex(res);
});

app.get(['/admin', '/admn'], requireAuth, (req, res) => {
  entregarIndex(res);
});

app.use((req, res) => {
  res.redirect('/pago');
});

const servidor = app.listen(PORT, () => {
  console.log(`🚀 Servidor ejecutándose en el puerto ${PORT}`);
});

module.exports = { app, servidor };