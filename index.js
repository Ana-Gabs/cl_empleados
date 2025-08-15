require('dotenv').config({ path: '../gateway/.env' });
const express = require('express');
const cors = require('cors');
const { ObjectId } = require('mongodb');
const { connectToMongo, getDb } = require('./config/db');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const validarEmpleadoCliente = require('./middlewares/validarEmpleadoCliente');
const { enviarCorreoRegistroEmpleado } = require('./utils/correoEmpleado');

const app = express();
app.use(cors());
app.use(express.json());

// Generar usuario y contraseña
function generarCredenciales(nombre, apellido) {
  const base = (nombre + apellido).replace(/\s+/g, '').toLowerCase().substring(0, 6);
  const aleatorio = Math.floor(100 + Math.random() * 900);
  const usuario = `${base}${aleatorio}`;
  const clave = crypto.randomBytes(4).toString('hex');
  return { usuario, clave };
}

// Crear empleado_cliente
// Función para generar código único del empleado
function generarCodigoEmpleado(nombres, apellidos) {
  const nombreCorto = nombres.replace(/\s+/g, '').substring(0, 3).toUpperCase();
  const apellidoCorto = apellidos.replace(/\s+/g, '').substring(0, 3).toUpperCase();
  const aleatorio = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${nombreCorto}-${apellidoCorto}-${aleatorio}`;
}

// Ruta para crear empleado_cliente
app.post('/empleados_clientes/crear', validarEmpleadoCliente, async (req, res) => {
  const db = getDb();
  const datos = req.body;

  try {
    // Verificar si el correo ya existe
    const existe = await db.collection('empleados_clientes').findOne({ email: datos.email });
    if (existe) {
      return res.status(409).json({ message: 'Ya existe un usuario con ese correo.' });
    }

    // Buscar cliente
    const cliente = await db.collection('clientes').findOne({ codEmpresa: datos.codEmpresa });
    if (!cliente) {
      return res.status(404).json({ message: 'Cliente no encontrado con ese código.' });
    }

    if (cliente.aplicativosRestantes <= 0) {
      return res.status(400).json({ message: 'No hay aplicativos disponibles para este cliente.' });
    }

    // Generar credenciales
    const { usuario, clave } = generarCredenciales(datos.nombres, datos.apellidos);
    const claveHasheada = await bcrypt.hash(clave, 10);
    const checkUnico = generarCodigoEmpleado(datos.nombres, datos.apellidos);

    const nuevoEmpleado = {
      nombres: datos.nombres,
      apellidos: datos.apellidos,
      telefono: datos.telefono,
      email: datos.email,
      nombreUsuario: usuario,
      contrasena: claveHasheada,
      rol: 'usuario externo',
      checkUnico,
      codEmpresa: datos.codEmpresa,
      creadoEn: new Date(),
    };
    

    // Insertar nuevo empleado
    await db.collection('empleados_clientes').insertOne(nuevoEmpleado);

    // Descontar 1 aplicativo
    await db.collection('clientes').updateOne(
      { codEmpresa: datos.codEmpresa },
      { $inc: { aplicativosRestantes: -1 } }
    );

    // Enviar correo
    try {
      await enviarCorreoRegistroEmpleado(
        datos.email,
        cliente.nomEmpresa,
        usuario,
        clave
      );
    } catch (errorCorreo) {
      console.error('Error al enviar correo:', errorCorreo.message);
    }

    res.status(201).json({
      message: 'Empleado registrado exitosamente',
      nombreUsuario: usuario,
      claveAcceso: clave,
      checkUnico
    });

  } catch (error) {
    console.error('Error al registrar empleado_cliente:', error);
    res.status(500).json({ message: 'Error interno del servidor.' });
  }
});


// Obtener todos los empleados_cliente
app.get('/empleados_clientes', async (req, res) => {
  try {
    const db = getDb();
    const lista = await db.collection('empleados_clientes').find().toArray();
    res.json(lista);
  } catch (error) {
    res.status(500).json({ message: 'Error al obtener usuarios' });
  }
});

app.post('/empleados_clientes/by-codEmpresa', async (req, res) => {
  const { codEmpresa } = req.body;

  if (!codEmpresa) {
    return res.status(400).json({ message: 'codEmpresa es requerido' });
  }

  try {
    const db = getDb();
    const empleados = await db
      .collection('empleados_clientes')
      .find({ codEmpresa })
      .toArray();

    res.json(empleados);
  } catch (error) {
    console.error('Error al obtener empleados por codEmpresa:', error);
    res.status(500).json({ message: 'Error al obtener empleados' });
  }
});

// Obtener por ID (POST)
app.post('/empleados_clientes/obtener', async (req, res) => {
  const { id } = req.body;
  if (!id || !ObjectId.isValid(id)) {
    return res.status(400).json({ message: 'ID inválido o no proporcionado' });
  }

  try {
    const db = getDb();
    const usuario = await db.collection('empleados_clientes').findOne({ _id: new ObjectId(id) });
    if (!usuario) return res.status(404).json({ message: 'Empleado no encontrado' });

    const { contrasena, ...sinContrasena } = usuario;
    res.json(sinContrasena);
  } catch (error) {
    res.status(500).json({ message: 'Error al obtener empleado' });
  }
});

// Editar empleado_cliente (PUT)
app.put('/empleados_clientes/editar', async (req, res) => {
  const { id, ...campos } = req.body;
  if (!id || !ObjectId.isValid(id)) {
    return res.status(400).json({ message: 'ID inválido o no proporcionado' });
  }

  const camposPermitidos = ['nombres', 'apellidos', 'telefono', 'email', 'checkUnico'];
  const actualizaciones = {};
  camposPermitidos.forEach(campo => {
    if (campos[campo] !== undefined) actualizaciones[campo] = campos[campo];
  });

  if (Object.keys(actualizaciones).length === 0) {
    return res.status(400).json({ message: 'No se proporcionaron campos para actualizar' });
  }

  try {
    const db = getDb();
    const result = await db.collection('empleados_clientes').updateOne(
      { _id: new ObjectId(id) },
      { $set: actualizaciones }
    );

    if (result.modifiedCount === 0) {
      return res.status(404).json({ message: 'Empleado no actualizado o no encontrado' });
    }

    res.json({ message: 'Empleado actualizado correctamente' });
  } catch (error) {
    res.status(500).json({ message: 'Error al actualizar empleado' });
  }
});

// Eliminar empleado_cliente
app.delete('/empleados_clientes/eliminar', async (req, res) => {
  const { id } = req.body;
  if (!id || !ObjectId.isValid(id)) {
    return res.status(400).json({ message: 'ID inválido o no proporcionado' });
  }

  try {
    const db = getDb();
    const result = await db.collection('empleados_clientes').deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: 'Empleado no encontrado' });
    }

    res.json({ message: 'Empleado eliminado correctamente' });
  } catch (error) {
    res.status(500).json({ message: 'Error al eliminar empleado' });
  }
});

// Iniciar servidor
const PORT = process.env.PORT_EMPLEADOS_CLI || 3009;
connectToMongo().then(() => {
  app.listen(PORT, () => {
    console.log(`Servidor de empleados_clientes corriendo en el puerto ${PORT}`);
  });
});
