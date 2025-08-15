const nodemailer = require('nodemailer');

const EMAIL_ADDRESS = process.env.EMAIL_ADDRESS;
const EMAIL_PASSWORD = process.env.EMAIL_PASSWORD;

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: EMAIL_ADDRESS,
    pass: EMAIL_PASSWORD,
  },
  tls: {
    rejectUnauthorized: false,
  }
});

const enviarCorreoRegistroEmpleado = async (emailDestino, nombreEmpresa, usuario, contraseña) => {
  const html = `
    <h2>¡Bienvenido a la plataforma Clima Laboral!</h2>
    <p>Has sido registrado como <strong>empleado de la empresa ${nombreEmpresa}</strong>.</p>
    <p>Ya puedes ingresar a la plataforma para contestar los cuestionarios asignados.</p>
    <p><strong>Usuario:</strong> ${emailDestino}</p>
    <p><strong>Contraseña:</strong> ${contraseña}</p>
    <p>Te recomendamos cambiar tu contraseña después del primer inicio de sesión.</p>
  `;

  const mailOptions = {
    from: EMAIL_ADDRESS,
    to: emailDestino,
    subject: 'Acceso a Clima Laboral - Empleado registrado',
    html,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log('Correo de acceso enviado a:', emailDestino);
  } catch (error) {
    console.error('Error al enviar correo:', error);
    throw new Error('Error al enviar el correo');
  }
};

module.exports = { enviarCorreoRegistroEmpleado };
