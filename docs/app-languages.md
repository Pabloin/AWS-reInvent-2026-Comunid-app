# Idiomas de la app

La app web ofrece español, inglés y portugués desde el selector ES / EN / PT en la esquina superior derecha, siguiendo el formato de la landing. La elección se conserva con la clave `comunid:language`, compartida con la landing. Cambiar de idioma conserva el formulario, la sesión y el pasaporte abiertos.

Los textos de la app están en `front_mobile/src/locales/es.json`, `en.json` y `pt.json`. Incluyen bienvenida, registro de invitados, autenticación y recuperación de cuenta, perfil, cámara, encuentros, pasaporte, controles accesibles y mensajes de validación. Las claves son comunes a los tres archivos. Las frases dinámicas usan parámetros como `{name}`, `{count}` o `{email}`.

`translations.ts` proporciona `t`, `useLanguage` y `setLanguage`. Los componentes se suscriben al idioma mediante `useLanguage`; `t` también funciona en las operaciones asíncronas. Los avisos ya visibles se traducen al cambiar de idioma. Los países y las fechas se muestran con `Intl` usando el idioma seleccionado. Los nombres, historias y otros contenidos escritos por participantes conservan el texto original.

Para añadir o cambiar un texto, actualizar los tres catálogos y usar `t` en el componente. El selector no instala paquetes de traducción ni consulta servicios externos.
