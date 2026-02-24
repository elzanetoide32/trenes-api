const express = require("express");
const dayjs = require("dayjs");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));
const BASE_URL = "https://ariedro.dev/api-trenes";

// 🔎 1. Buscar estaciones (para el selector del usuario)
app.get("/estaciones", async (req, res) => {
  try {
    const { idRamal, nombre = "" } = req.query;

    let url = `${BASE_URL}/infraestructura/estaciones`;

    if (idRamal) {
      url += `?idRamal=${idRamal}`;
    } else if (nombre) {
      url += `?nombre=${nombre}`;
    }

    const response = await fetch(url);
    const data = await response.json();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: "Error obteniendo estaciones" });
  }
});

/////buscar ramales
app.get("/ramales/:idGerencia", async (req, res) => {
  try {
    const idGerencia = req.params.idGerencia;

    const response = await fetch(
      `${BASE_URL}/infraestructura/ramales?idGerencia=${idGerencia}`
    );

    const data = await response.json();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: "Error obteniendo ramales" });
  }
});
/////optener gerencias
app.get("/gerencias", async (req, res) => {
  try {
    const response = await fetch(
      `${BASE_URL}/infraestructura/gerencias`
    );
    const data = await response.json();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: "Error obteniendo gerencias" });
  }
});

// 🚆 2. Obtener 3 servicios más cercanos en ambos sentidos
app.get("/proximos/:idEstacion", async (req, res) => {
  try {
    const idEstacion = req.params.idEstacion;

    if (!idEstacion || idEstacion === "undefined") {
      return res.status(400).json({ error: "ID estación inválido" });
    }

    const ahora = dayjs();
    const fecha = ahora.format("YYYY/MM/DD");
    const hora = ahora.format("HH:mm");

    const url = `${BASE_URL}/arribos/estacion/${idEstacion}?fecha=${fecha}&hora=${hora}&cantidad=15`;
    const response = await fetch(url);

    if (!response.ok) {
      const text = await response.text();
      console.error("Error API externa:", text);
      return res.status(500).json({ error: "API trenes falló" });
    }

    const data = await response.json();

    // 🔥 ACA ESTÁ LA CLAVE
    const resultados = data.results || [];

    if (resultados.length === 0) {
      return res.json({
        estacion: idEstacion,
        sentidos: {}
      });
    }

    const sentidos = {
      ida: [],
      vuelta: []
    };

    resultados.forEach((item) => {
      const servicio = item.servicio;
      const arribo = item.arribo;

      if (!servicio || !servicio.horaSalida) return;

      // construir hora HH:mm desde hours/minutes
      const hours = servicio.horaSalida.hours ?? 0;
      const minutes = servicio.horaSalida.minutes ?? 0;
      const horaTren = dayjs(
        `${fecha} ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
        "YYYY/MM/DD HH:mm"
      );

      const diff = horaTren.diff(ahora, "minute");

        if (diff < 2) return;
      // aceptar trenes cercanos (incluye atrasados leves)
      const trenData = {
        numero: servicio.numero,
        destino: servicio.hasta?.nombre || "Desconocido",
        origen: servicio.desde?.nombre,
        hora: horaTren.format("HH:mm"),
        minutosRestantes: diff,
        andén: arribo?.anden?.nombre || "-"
      };

      // usar el sentido real de la API
      if (servicio.sentido === 1) {
        sentidos.ida.push(trenData);
      } else {
        sentidos.vuelta.push(trenData);
      }
    });

    // ordenar por proximidad
    sentidos.ida.sort((a, b) => a.minutosRestantes - b.minutosRestantes);
    sentidos.vuelta.sort((a, b) => a.minutosRestantes - b.minutosRestantes);

    // limitar a 3 como panel real
    sentidos.ida = sentidos.ida.slice(0, 3);
    sentidos.vuelta = sentidos.vuelta.slice(0, 3);

    res.json({
      estacion: idEstacion,
      horaActual: ahora.format("HH:mm"),
      sentidos
    });

  } catch (error) {
    console.error("Error en /proximos:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "Error obteniendo próximos trenes" });
    }
  }
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});