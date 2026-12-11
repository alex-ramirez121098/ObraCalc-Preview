/**
 * ObraCalc AI Vision Worker
 * Deploy as a Cloudflare Worker. Configure OPENAI_API_KEY as a secret
 * and ALLOWED_ORIGIN as https://alex-ramirez121098.github.io
 */
const MODEL = "gpt-6.2-astra";
const MAX_IMAGE_CHARS = 13_500_000;
const MAX_MESSAGE_CHARS = 4000;
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function corsHeaders(origin, allowedOrigin) {
  const allowed = allowedOrigin || "https://alex-ramirez121098.github.io";
  return {
    "access-control-allow-origin": origin === allowed ? origin : allowed,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "Content-Type",
    "vary": "Origin"
  };
}

function reply(data, status, origin, allowedOrigin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...corsHeaders(origin, allowedOrigin) }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowedOrigin = env.ALLOWED_ORIGIN || "https://alex-ramirez121098.github.io";

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(origin, allowedOrigin)
      });
    }

    if (origin && origin !== allowedOrigin) {
      return reply({ error: "Origen no autorizado." }, 403, origin, allowedOrigin);
    }
    if (request.method !== "POST") {
      return reply({ error: "Usa el método POST." }, 405, origin, allowedOrigin);
    }
    if (!env.OPENAI_API_KEY) {
      return reply({ error: "Falta configurar la clave privada del servicio de IA." }, 503, origin, allowedOrigin);
    }

    try {
      const body = await request.json();
      const action = body && body.action || "analyze";
      const image = body && body.image;
      const moduleName = String(body && body.module || "construcción").slice(0, 80);
      let instructions, input;
      if (action === "chat") {
        const message = String(body && body.message || "").trim();
        if (!message || message.length > MAX_MESSAGE_CHARS) return reply({ error: "Escribe una consulta de hasta 4,000 caracteres." }, 400, origin, allowedOrigin);
        instructions = "Eres el asistente técnico de ObraCalc. Responde en español claro y práctico sobre construcción, materiales, mediciones, presupuestos, lectura de planos y procedimientos. Explica supuestos y unidades. No inventes normas ni datos de diseño. Para elementos estructurales, advierte que dimensiones, refuerzo y conexiones deben verificarse con planos y un profesional competente. Si falta información, pregunta lo esencial. No afirmes que una fotografía permite obtener medidas exactas sin escala.";
        input = [{ role: "user", content: [{ type: "input_text", text: "Módulo actual: " + moduleName + "\nConsulta: " + message }] }];
      } else if (action === "analyze") {
        if (typeof image !== "string" || !/^data:image\/(png|jpeg|jpg|webp);base64,/.test(image)) {
          return reply({ error: "La imagen debe ser PNG, JPG o WEBP." }, 400, origin, allowedOrigin);
        }
        if (image.length > MAX_IMAGE_CHARS) return reply({ error: "La imagen es demasiado grande. Reduce su tamaño e inténtalo de nuevo." }, 413, origin, allowedOrigin);
        input = [{ role: "user", content: [
          { type: "input_text", text: "Identifica la estructura y extrae solamente los datos que puedas verificar visualmente." },
          { type: "input_image", image_url: image, detail: "high" }
        ] }];
        instructions = `Eres el escáner técnico de ObraCalc, una calculadora de construcción.
Analiza la fotografía como referencia visual. Módulo seleccionado: ${moduleName}.
Devuelve SOLAMENTE un objeto JSON válido con esta forma:
{"module":"rejas|escaleras|puertas|estribos|perlines|gypsum|concreto|paredes|ceramica|otro","title":"...","description":"...","confidence":"alta|media|baja","fields":{},"uncertain_fields":[],"questions":[]}
En fields usa únicamente IDs de campos reales de ObraCalc: rejas(height,width,bar,gap,stock), escaleras(rise,run), puertas(height,width,openingType,leaves,frame,inner,postEmbed,stock), estribos(beamW,beamH,cover,spacing,length,hook,stock), perlines(roofLength,roofWidth,spacing,stock), gypsum(roomLength,roomWidth,sheetL,sheetW,studSpacing,stock), concreto(cLength,cWidth,cHeight,cementYield,sandRatio,gravelRatio), paredes(wallLength,wallHeight,blockL,blockH), ceramica(areaLength,areaWidth,tileL,tileW,tilesPerBox,adhesiveRate,bagWeight,groutRate). Usa únicamente valores claramente visibles o dados por el usuario. No deduzcas medidas físicas a partir de una foto sin escala. Nunca inventes dimensiones, espesores, perfiles, separaciones ni cantidades. Para cada dato no verificable, deja el campo fuera y agrega su nombre a uncertain_fields o formula una pregunta. Distingue puertas abatibles y corredizas solo si la imagen lo permite. Si no puedes identificar el elemento, module debe ser "otro". La foto no sustituye planos ni mediciones en sitio.`;

      } else {
        return reply({ error: "Acción no reconocida." }, 400, origin, allowedOrigin);
      }

      const aiResponse = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          "authorization": `Bearer ${env.OPENAI_API_KEY}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model: MODEL,
          instructions,
          input
        })
      });

      const raw = await aiResponse.json();
      if (!aiResponse.ok) {
        return reply({ error: "El servicio de análisis no pudo completar la solicitud.", detail: raw.error?.message || "Error del proveedor." }, 502, origin, allowedOrigin);
      }

      const outputText = (raw.output || [])
        .flatMap(item => item.content || [])
        .filter(item => item.type === "output_text")
        .map(item => item.text)
        .join("\n");
      if (!outputText) {
        return reply({ error: "La IA no devolvió un análisis legible." }, 502, origin, allowedOrigin);
      }

      if (action === "chat") return reply({ ok: true, answer: outputText }, 200, origin, allowedOrigin);

      let analysis;
      try {
        const clean = outputText.replace(/^```json\s*/i, "").replace(/\s*```$/, "");
        analysis = JSON.parse(clean);
      } catch {
        return reply({ error: "La respuesta del análisis no tuvo el formato esperado." }, 502, origin, allowedOrigin);
      }

      return reply({ ok: true, analysis }, 200, origin, allowedOrigin);
    } catch (error) {
      return reply({ error: "No se pudo procesar la imagen. Comprueba tu conexión e inténtalo de nuevo." }, 500, origin, allowedOrigin);
    }
  }
};
