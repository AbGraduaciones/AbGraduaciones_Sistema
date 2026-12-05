const mongoose = require('mongoose');

const cuentaSchema = new mongoose.Schema({
  id: {
    type: String
  },
  cliente: {
    type: mongoose.Schema.Types.Mixed,
    ref: 'Cliente',
    required: true
  },
  alumno: {
    type: String
  },
  paquete: {
    type: String
  },
  monto: {
    type: Number,
    required: true,
    min: [1, 'El monto debe ser mayor a cero']
  },
  saldo: {
    type: Number,
    required: true,
    default: function() {
      return this.monto;
    }
  },
  pagos: {
    type: [Number],
    default: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  },
  entregas: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  eleccionEspecial: {
    type: String,
    default: ''
  },
  colorMarco: { type: String, default: '' },
  observaciones: { type: String, default: '' },
  cargoExtraRegalia: { type: Number, default: 0 },
  generacion: { type: String, default: '' },
  especialidadEscultura: { type: String, default: '' },
  modeloAnillo: { type: String, default: '' },
  obsequioCalenda: { type: String, default: '' },
  tipoPanoramica: { type: String, default: '' },
  tipoPrenda: { type: String, default: 'Camisa Personalizada' },
  incluyePlayera: { type: Boolean, default: false },
  tallaPlayera: { type: String, default: '' },
  incluyeCamisa: { type: Boolean, default: false },
  tallaCamisa: { type: String, default: '' },
  incluyeBata: { type: Boolean, default: false },
  tallaBata: { type: String, default: '' },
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
  esContadoEfectivo: {
    type: Boolean,
    default: false
  },
  fecha: {
    type: Date,
    default: Date.now
  },
  pagada: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Cuenta', cuentaSchema);