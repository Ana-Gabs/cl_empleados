const validarEmpleadoCliente = (req, res, next) => {
  const { nombres, apellidos, telefono, email, codEmpresa } = req.body;

  if (!nombres || !apellidos || !telefono || !email || !codEmpresa) {
    return res.status(400).json({ message: 'Faltan campos obligatorios.' });
  }

  if (!/^\d{10}$/.test(telefono)) {
    return res.status(400).json({ message: 'El teléfono debe tener 10 dígitos.' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ message: 'Correo electrónico no válido.' });
  }

  next();
};

module.exports = validarEmpleadoCliente;
