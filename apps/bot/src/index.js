require("dotenv").config();
const QRCode = require("qrcode");

const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const cron = require("node-cron");

const express = require("express");
const cors = require("cors");

const app = express();

app.use(cors());

let latestQr = null;

const prisma = require("./prisma");

const client = new Client({
  authStrategy: new LocalAuth({
    dataPath: process.env.SESSION_PATH,
  }),
  puppeteer: {
    headless: true,
    args: ["--no-sandbox"],
  },
});

client.on("qr", async (qr) => {
  console.log("Escaneá este QR:");

  qrcode.generate(qr, { small: true });

  latestQr = await QRCode.toDataURL(qr);
});

client.on("ready", async () => {
  console.log("WhatsApp listo 🚀");

  await enviarMensajes();
});

async function enviarMensajes() {
  console.log("Enviando mensajes...");

  const contactos = await prisma.contact.findMany({
    where: {
      active: true,
    },
  });

  const template = await prisma.messageTemplate.findFirst();

  if (!template) {
    console.log("No existe template");
    return;
  }

  for (const contacto of contactos) {
    try {
      const numero = `${contacto.phone}@c.us`;

      const existe = await client.isRegisteredUser(numero);

      if (!existe) {
        console.log(`Número inválido: ${numero}`);
        continue;
      }

      await client.sendMessage(
        numero,
        `
Hola 👋 
Te recordamos el pago mensual de $2000 de socio del Hogar de Ancianos

Alias: polo.jamon.balde
CBU: 014033340164240009229

Recordamos enviar el comprobante a este número

Muchas gracias por su colaboración! ❤️
        `,
      );

      console.log(`Enviado a ${contacto.phone}`);

      await prisma.sendHistory.create({
        data: {
          phone: contacto.phone,
          message: template.content,
          success: true,
        },
      });

      await delay(20000);
    } catch (error) {
      console.log(error);

      await prisma.sendHistory.create({
        data: {
          phone: contacto.phone,
          message: template.content,
          success: false,
          error: error.message,
        },
      });
    }
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// TEST cada minuto
// cron.schedule("* * * * *", () => {
//   enviarMensajes();
// });

app.get("/qr", (req, res) => {
  res.json({
    qr: latestQr,
  });
});

app.listen(3001, () => {
  console.log("API QR running on 3001");
});

client.initialize();
