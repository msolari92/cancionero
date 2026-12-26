# Cancionero

App web instalable (PWA) para tocar la guitarra. La usa una sola persona, en un celular y una tablet Android con Chrome, y desde la PC. No es programadora: **explicar todo en español simple, decir qué tiene que hacer ella y hacer el resto**.

Este archivo guarda las reglas acordadas. Si algo del código lo contradice, manda este archivo.

## Los dos usos

1. **Mi cancionero:** guardar, corregir y ordenar canciones, sobre todo rock nacional argentino, pero de cualquier género.
2. **El asado:** alguien pide un tema y hay que estar tocándolo en menos de 30 segundos, con una mano, de noche y con la guitarra encima. **Ante la duda en cualquier decisión de diseño, gana este uso.**

## Forma de trabajo

- Una etapa por vez. Al terminar cada una: correr los tests, probar la app en tamaño de celular y de tablet, hacer un commit con mensaje claro en español y dar una lista corta de cosas para revisar en los dispositivos.
- No empezar la etapa siguiente sin aprobación.
- Pedir confirmación antes de crear el repositorio o publicar por primera vez.
- Nunca pedir contraseñas ni tokens en el chat. Los ingresos se hacen en el navegador.
- Programas nuevos: con winget y con aprobación previa.

### Etapas

1. Buscador, botones a los sitios, "Pegar y tocar", formato de acordes, Compartir de Android, guardado en el dispositivo, lectura compacta y respaldo simple (adelantado de la 5). Publicar e instalar en Android.
2. Ingreso con Google y sincronización entre celular, tablet y PC, pasando lo ya guardado sin perder nada. Carga en tanda.
3. Editor de acordes tocando la sílaba (los acordes propuestos ya están: se adelantaron a la etapa 1). Resumir estribillos repetidos.
4. Tono, cejilla, diagramas y scroll automático.
5. Listas en vivo, versiones y respaldo completo.
6. Pulido final en celular y tablet.

## Prohibido

- La app NO descarga, scrapea, incrusta ni pasa por proxy contenido de LaCuerda, Cifra Club, Ultimate Guitar, Songsterr ni de ningún otro sitio. No agregar esa función ni proponerla.
- Nunca subir al repositorio (es público) canciones reales ni respaldos. Tampoco el correo de la persona: los commits se firman con la dirección privada de GitHub, configurada solo en este repositorio. En ejemplos y tests, **solo canciones inventadas**.
- No activar el plan pago de Firebase ni analíticas.

## Buscar

- La pantalla inicial es un buscador grande. Busca mientras se escribe, por título, artista o parte de la letra, sin importar tildes ni errores chicos de tipeo.
- Primero lo que está en el cancionero; un toque y se abre lista para tocar.
- Siempre visibles, botones para buscar ese texto afuera: LaCuerda, Cifra Club, Ultimate Guitar, Songsterr y toda la web. Abren en el navegador **Google limitado a ese sitio** (elegido por la persona). Chordify es opcional y viene apagado.
- En ajustes se pueden ordenar, apagar o agregar sitios.
- Qué deja copiar cada sitio (visto en diciembre de 2026): Cifra Club y Ultimate Guitar, sí. Songsterr dibuja la tablatura: lleva la etiqueta "solo ver". LaCuerda no deja seleccionar en su versión para celulares, pero sí en la de computadoras: la persona la pide con la opción "Sitio para computadoras" de Chrome, y la app lo explica la primera vez. La persona necesita usar LaCuerda.
- Al copiar, conviene mantener apretado sobre el título: Cifra Club frena el menú encima de la letra.
- Mostrar también recientes y favoritas.
- El buscador (`buscar.ts`) se prepara en los ratos libres y actualiza solo la canción que cambió, para que responda desde la primera letra.

## Traer una canción

- **Camino rápido:** copiar en el sitio, volver y tocar "Pegar y tocar". Abre directo en lectura, sin formularios, y se guarda sola. Título y artista se deducen del texto o de lo buscado, que puede ser el tema, el artista o "Tema - Artista". Lo dudoso se marca "para revisar".
- Si quedaron guardadas canciones con el artista adentro del título, "Ver todas" muestra cómo se corrigen y lo hace con un toque (`nombres.ts`). No se hace solo al abrir: si otro dispositivo ya lo corrigió a mano, quedarían dos versiones.
- Si el navegador no deja leer el portapapeles: cuadro grande para pegar a mano.
- **Camino más corto:** Compartir → Cancionero. `share_target` con POST atendido por el service worker (el texto es largo y GitHub Pages no procesa POST).
- Al volver después de un botón de búsqueda: recordar qué tema se buscaba y, si el navegador lo permite, detectar lo copiado y ofrecer "Tocar lo que copiaste".
- **Carga en tanda** (PC): pegar varias seguidas sin salir de la pantalla, con lista de pendientes. Cada pendiente se anota como "Tema - Artista" y se tacha por el título (`pendientes.ts`).
- **Camino completo:** vista previa editable con título, artista, tono, cejilla, enlace de origen y notas.
- Se pega el texto, no el enlace. Puede venir la página entera: encontrar la canción, descartar el resto y dejar recuperar lo descartado. Si llega solo un enlace, explicar que hay que copiar el texto y ofrecer abrir la página.
- En el celular, Cifra Club parte los renglones largos e intercala las mitades. Cada renglón verdadero empieza con un carácter invisible (U+200B): `unirPartidos` los vuelve a pegar. Las tablaturas y el pie de la página no traen esa marca y nunca se pegan a nada.
- Quien pasa los acordes a veces escribe adentro de la canción ("esta es la figura de la intro", "y repite hasta el final"). `comentarios.ts` los reconoce por las palabras de músico y los guarda como comentario (`> texto`): se ven en gris, como un párrafo, no llevan acordes y no cortan la canción. Una letra que nombra una guitarra sigue siendo letra.
- Detectar líneas de acordes, conservar su posición exacta sobre las sílabas y reconocer secciones. **Conservar siempre el texto original pegado.**
- Aceptar cifrado latino y americano, en mayúsculas o minúsculas. Cuidado con palabras de la letra que parecen acordes: "la", "si", "sol", "mi".
- Si la canción ya existe, guardarla como otra versión y dejar elegir la preferida. Nunca pisar.

## Acordes en toda la letra (etapa 3)

- Si una estrofa o estribillo no tiene acordes y otra sección similar sí, proponer copiarlos verso por verso. En el camino rápido, mostrarlos ya puestos con un estilo distinto y poder ocultarlos con un toque.
- Ya hecho: los propuestos se calculan al abrir la canción y **nunca se guardan en la letra**; se ven en otro color (azul de día, arena de noche) y subrayados. Se ocultan desde el encabezado o la barra, y se recuerda por canción y por dispositivo. En "Editar" se pueden sumar a la letra para corregirlos.
- Cómo se elige la parte parecida: primero el mismo texto, después el mismo nombre de sección, después el largo en sílabas. Un puente o un estribillo con nombre no toma acordes de una estrofa.
- Si la letra de una parte sin acordes ya apareció con acordes, aunque esté cortada en otros renglones o con una palabra cambiada, cada acorde va a la misma palabra. Los versos nuevos entre dos conocidos toman los del verso que estaba en su lugar; si ahí se cantaba sin acordes, quedan sin acordes. Solo cuenta si coincide buena parte de la letra: "creo en el" se repite en cualquier canción.
- Pantalla "Acordes" (desde la lectura o desde Editar): tocar una sílaba pone o cambia su acorde; ◀ ▶ lo mueven de sílaba libre en sílaba libre; Borrar y Deshacer. Cada cambio se guarda solo y reescribe únicamente ese renglón. Al corregir una parte con propuestos, los de esa parte pasan a la letra: lo que se ve es lo que se guarda.

## Formato de acordes (siempre, también después de cambiar el tono)

- Cifrado latino con sostenidos: DO, DO#, RE, RE#, MI, FA, FA#, SOL, SOL#, LA, LA#, SI.
- Mayores en mayúsculas (RE, RE7, SOLmaj7). Menores con solo la inicial en mayúscula (Rem, Fa#m, Lam7, Sim7b5).
- **Solo los menores** llevan inicial mayúscula; lo demás va en mayúsculas (REsus4, SOL5, SIdim). El bajo, siempre en mayúsculas (Lam/SOL).
- Bemoles a su equivalente: REb = DO#, MIb = RE#, SOLb = FA#, LAb = SOL#, SIb = LA#, DOb = SI, FAb = MI. También MI# = FA y SI# = DO. Igual para el bajo: DO/SIb → DO/LA#, G/B → SOL/SI.
- No tocar los bemoles del tipo de acorde: Bm7b5 → Sim7b5, E7b9 → MI7b9.
- Si el nombre nuevo es más largo, el acorde sigue empezando sobre la misma sílaba y no se pega al siguiente.
- En ajustes se puede pasar a cifrado americano o a bemoles. Todo cubierto con tests.

## Pantalla de lectura

- Prioridad máxima: que entre la mayor cantidad de letra posible. Barras que se ocultan, márgenes mínimos, interlineado compacto.
- Columnas automáticas: 1 en celular vertical, 2 o más en tablet u horizontal.
- "Ajustar a pantalla" busca la combinación de columnas y tamaño que muestre toda la canción, con un mínimo legible configurable (inicial: 13 en celular, 14 en tablet; la pantalla se usa cerca). Si no entra: una columna y scroll. Una columna más solo se usa si agranda la letra (8 % o más), y nunca queda una columna vacía.
- Agrandar o achicar con dos dedos. El ajuste se recuerda por canción y por dispositivo.
- Opción para resumir estribillos repetidos, apagada al principio: en Ajustes para todas y en la barra para cada canción (se recuerda por dispositivo). Solo se resume una parte de dos versos o más con la misma letra que una anterior y sin acordes o con los mismos; queda un renglón "↻ Estribillo" con el comienzo.
- Un acorde nunca se separa de su sílaba, tampoco al cortar una línea.
- Tablaturas de 6 cuerdas en letra monoespaciada, sin cortes malos y plegables.
- Dos temas elegidos por la persona: de día, "Vinilo" (blanco con acordes rojos), y de noche, "Noche de campo" (azul profundo con acordes celestes). **Arranca de día**; se pasa a la noche con la luna del inicio, o en Ajustes, y se recuerda en cada dispositivo. Los colores están solo al principio de `estilos.css`. Acordes bien contrastados. Botones grandes. La pantalla no se apaga.

## Mientras toco (etapas 4 y 5)

- Scroll automático con velocidad ajustable y pausa al tocar la pantalla; recordar la velocidad por canción.
- Cambiar tono por semitonos y elegir cejilla, recordando el ajuste.
- Diagrama de guitarra al tocar un acorde, con posiciones alternativas, sin tapar la letra.
- Ya hecho (etapa 4):
  - **Tono y cejilla:** en la barra de abajo de la lectura, con − y +. Tocar el valor vuelve al original.
  - **Qué se guarda:** `semitonos` cambia lo que suena. `cejillaUso` es la cejilla con la que se toca; si es null, vale la que dice la canción. Al cambiar de cejilla, los acordes se corren para que suene igual. La cuenta está en `corrimiento()`.
  - **Qué no se toca:** la letra guardada nunca cambia. Los acordes se corren al mostrarlos, con el formato elegido, y "Acordes" avisa que ahí se ven como están escritos.
  - **Diagramas:** salen al tocar un acorde, en la esquina contraria, con ◀ ▶ para las otras posiciones. Si el acorde no está igual en la base, se muestra el más parecido con un aviso.
  - **Scroll automático:** "▶ Desplazar solo" aparece cuando la canción no entra en la pantalla. Un toque lo frena y otro lo sigue; en la PC, también la barra espaciadora. La velocidad va de 1 a 30 y se ajusta al tamaño de letra. La primera vez se elige para que la canción pase en unos tres minutos; si se cambia, queda guardada en la canción.
  - Semitonos, cejilla y velocidad se sincronizan. Las canciones guardadas antes los toman con `completar()`.
- Listas en vivo: ordenar y pasar a la siguiente con deslizamiento o botón. "Agregar a la lista de hoy" con un toque.
- Un lugar para anotar el rasgueo.
- Ya hecho (etapa 5):
  - **Lista de hoy:** "+ Hoy" en la barra de la lectura agrega o saca la canción. La lista se crea sola. El día nuevo empieza a las 6 de la mañana, para que un asado que sigue después de medianoche sea una sola lista. Su nombre interno es siempre `hoy-FECHA`: si se arma en dos dispositivos sin señal, después es una sola.
  - **Tocar una lista:** la dirección es `#/c/CANCION/LISTA`. Se pasa de tema deslizando hacia el costado, con el botón "Siguiente" o con las flechas del teclado. Volver lleva a la lista, no al tema anterior. Cuando termina el scroll automático, aparece "Siguiente".
  - **Ordenar:** se arrastra del ☰. Los temas que están en la papelera, o que todavía no llegaron, no se ven pero conservan su lugar.
  - **Versiones:** `preferida` guarda cuándo se eligió y manda la última. Si hay una preferida, es la única que sale al buscar, en recientes, en favoritas y en "Ver todas", con "2 versiones" al lado; si no se eligió, salen todas. En la lectura se pasa de una a otra.
  - **Rasgueo:** se anota en "Editar" con botones ↓ ↑ ✕ y se ve en un renglón arriba de la letra.

## Datos

- Sincronización automática entre celular, tablet y PC con Firebase en plan gratuito Spark: ingreso con Google y Cloud Firestore con persistencia local.
- Solo la cuenta de la dueña o dueño puede leer y escribir. Nadie más puede registrarse. Probar las reglas antes de publicar.
- Se sincronizan canciones, versiones, tono, cejilla, velocidad, listas y favoritas. Tamaño de letra y columnas son de cada dispositivo.
- Guardar primero en el dispositivo y sincronizar después, sin hacer esperar. Aviso discreto si algo quedó sin sincronizar. Borrar manda a una papelera recuperable.
- Una canción se borra con el tacho: arriba en la lectura, en cada renglón de "Ver todas" y al final de "Editar". No pregunta antes: ofrece "Deshacer" (`Tacho.tsx`). En el inicio no está, porque ahí se toca apurado.
- Edición de la misma canción en dos dispositivos sin conexión: conservar las dos versiones.
- Cómo funciona: cada canción guarda su `rev` y cómo estaba la última vez que coincidió con la nube (`base`). Lo que difiere de la base está pendiente. La nube (y las reglas) solo aceptan un cambio hecho sobre el último `rev`; si otro dispositivo se adelantó, se combina campo por campo y, si los dos tocaron la letra, quedan las dos versiones. La persistencia local es la nuestra (IndexedDB), no la de Firestore, que se quedaría con el último cambio y pisaría el otro.
- "Borrar para siempre" deja en la nube una ficha vacía marcada como eliminada, para avisar a los demás dispositivos. La última vez que se tocó una canción no se sincroniza.
- El UID de la cuenta **no va al repositorio**: `firestore.rules` tiene un texto a reemplazar y las reglas completas se pegan en la consola. Los datos de `src/nube/config.ts` sí son públicos.
- El registro de cuentas nuevas se apaga en Authentication → Settings → User actions, después del primer ingreso.
- Guiar paso a paso en la consola de Firebase; los clics y el ingreso los hace la persona.
- Lo guardado abre con mala señal, pero sin complicar la app por el uso sin conexión.
- Exportar e importar todo en un archivo. Al importar, no duplicar ni pisar sin avisar. Recordar hacer un respaldo cuando haya muchos cambios.
- El respaldo (versión 2) lleva canciones, listas y ajustes; los de la versión 1 se siguen pudiendo recuperar. Los ajustes se traen solo si se marca la casilla, y el tamaño mínimo de letra no va, porque es de cada dispositivo. El recordatorio sale con 20 cambios o más; con la cuenta conectada, solo en la PC, para no molestar en el asado.
- Las listas se guardan en una base aparte (`cancionero-listas`) y se sincronizan aparte, en `usuarios/UID/listas`: si fallan, las canciones siguen. Al juntar dos cambios se suman los temas de los dos lados y se respeta lo que se sacó.
- **Si cambian las reglas de `firestore.rules`, hay que volver a pegarlas en la consola** con el UID puesto. Hasta entonces la app sigue andando y avisa en Ajustes qué falta.

## Tecnología

- React, TypeScript y Vite. Tests con Vitest. Publicación en GitHub Pages con GitHub Actions; ruta base `/cancionero/` y rutas con `#`.
- **Lector de acordes propio, no chordsheetjs:** su licencia es GPL-2.0 (obligaría a publicar toda la app con ella), no resuelve bien el latino en mayúsculas, confunde versos como "la la la" con acordes y no limpia páginas.
- Librerías nuevas: revisar antes que la licencia sea permisiva (MIT, ISC, Apache, BSD).
- Diagramas: datos de `@tombatossals/chords-db` (MIT, © 2016 David Rubert). Solo se usa `lib/guitar.json`, que se baja aparte la primera vez y queda guardado para usar sin señal.

### Comandos

```
npm run dev        # desarrollo
npm test           # tests
npm run build      # revisa tipos y construye
npm run preview    # prueba la versión final, con service worker
npm run test:nube  # reglas de seguridad y sincronización contra el simulador de Firebase
```

`test:nube` necesita Java 21 (instalado) en el PATH y usa firebase-tools 15, porque la 16 pide Java 25. **Correrlo siempre que cambien `firestore.rules` o `src/nube/`.** Para ver la app contra el simulador: construir con `VITE_EMULADOR=si` y `--outDir dist-simulado`.

### Dónde está cada cosa

- `src/acordes/`: leer un acorde (latino o americano) y escribirlo con el formato elegido. `transponer.ts` corre los acordes por semitonos y `posiciones.ts` busca cómo se toca cada uno.
- `src/cancion/`: cómo se guarda la letra. Es texto con los acordes entre corchetes, `[Lam]Luna de car[FA]tón`, y las partes entre llaves, `{Estribillo}`. Los comentarios empiezan con `> `. `proponer.ts` completa las partes sin acordes, `silabas.ts` separa los versos en sílabas y `editarAcordes.ts` pone, mueve y borra acordes de a uno.
- `src/importar/`: del texto pegado a una canción: limpiar la página, detectar acordes, separar los comentarios, deducir título.
- `src/datos/`: guardado, búsqueda, ajustes y respaldo. Las pantallas usan solo `repositorio.ts` y `listas.ts`, y no saben si hay sincronización. `cajon.ts` es lo que los dos tienen en común; `versiones.ts` elige la preferida.
- `src/nube/`: ingreso con Google y sincronización. `sincronizador.ts` decide qué sube y qué baja, y sirve para canciones y listas; lo propio de cada una está en `canciones.ts` con `combinar.ts`, y en `combinarListas.ts`. No saben nada de Firebase; `nubeFirestore.ts` y `firebase.ts` son lo único que lo usa, y se bajan aparte; `cuenta.ts` une todo.
- `src/lectura/`: pantalla de lectura (tono, cejilla y scroll automático en `Lectura.tsx`), "Ajustar a pantalla", `resumir.ts` (estribillos repetidos) y `Diagrama.tsx` (dibujo de un acorde).
- `src/pantallas/`: inicio, listas, editar, acordes, ajustes, cuenta, papelera, pegar a mano y carga en tanda.
- `src/sw.ts`: service worker: uso sin señal y Compartir.
- `src/util/texto.ts`: comparar textos sin tildes ni mayúsculas.
- `scripts/hacer-iconos.mjs`: dibuja los íconos de `public/`. Solo hace falta si cambia el dibujo.
- `.github/workflows/publicar.yml`: al subir a `main`, corre los tests, construye y publica. Si un test falla, no publica.
