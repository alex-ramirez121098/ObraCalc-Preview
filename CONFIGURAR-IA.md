# Configurar el escáner IA de ObraCalc Preview

Este archivo explica cómo activar el análisis de fotografías sin publicar la clave de OpenAI en el código de GitHub.

## Estado actual

- `worker.js` contiene el backend de análisis visual.
- La clave privada NO debe escribirse en `index.html`, `worker.js` ni en ningún archivo del repositorio.
- El escáner todavía no está conectado a la interfaz pública. Primero hay que desplegar el Worker y guardar sus secretos.
- Los cálculos locales de ObraCalc no dependen de este servicio.

## Requisitos

1. Una cuenta de Cloudflare para alojar el Worker.
2. Una clave de API de OpenAI con facturación/crédito habilitado. La API se factura por separado de una suscripción ChatGPT.
3. Acceso al panel de Cloudflare para configurar secretos y protección contra abuso.

## Pasos de configuración

1. Entra a Cloudflare y abre **Workers & Pages**.
2. Crea un Worker nuevo llamado, por ejemplo, `obracalc-ai`.
3. Copia el contenido completo de `worker.js` de este repositorio y pégalo en el editor del Worker.
4. Guarda e implementa el Worker.
5. En la configuración del Worker, abre **Settings > Variables and Secrets**.
6. Añade un secreto llamado `OPENAI_API_KEY` y pega allí la clave de API. No la compartas por chat ni la pongas en GitHub.
7. Añade una variable de texto llamada `ALLOWED_ORIGIN` con este valor exacto: `https://alex-ramirez121098.github.io`.
8. Configura un límite de solicitudes por IP en Cloudflare (Rate Limiting) y establece un límite de gasto/uso en el panel de API. La comprobación CORS no sustituye la protección contra abuso.
9. Copia la dirección HTTPS pública del Worker. Se necesitará para conectar el botón de análisis en ObraCalc.

## Seguridad y funcionamiento

- El navegador envía la fotografía al Worker; la clave privada permanece en Cloudflare.
- El Worker solo acepta solicitudes desde el dominio de GitHub Pages configurado.
- Las imágenes no se guardan en este Worker.
- La IA no debe inferir dimensiones físicas sin una referencia de escala. El usuario debe revisar y confirmar todos los datos antes de calcular.
- El servicio IA necesita Internet. Los módulos y cálculos locales deben seguir funcionando sin conexión.


## Conectar la interfaz de ObraCalc

Después de implementar el Worker, copia su URL HTTPS pública. En el archivo `ai-config.js`, busca `window.OBRACALC_AI_ENDPOINT = "";` y pega la URL HTTPS pública del Worker entre las comillas. Guarda el archivo y publica el cambio. Así no necesitas modificar el código principal de la aplicación. No pegues la clave de API en ese campo: ahí va únicamente la URL pública del Worker. El botón de análisis de foto y el chat del asistente usan el mismo Worker.

**Protección adicional obligatoria antes de abrirlo al público:** activa una regla de límite de solicitudes por IP en Cloudflare para el endpoint del Worker y establece límites de gasto/uso en la cuenta de API. CORS limita el origen del navegador, pero no evita por sí solo llamadas automatizadas.