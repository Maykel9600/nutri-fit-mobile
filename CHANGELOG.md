# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y versiones según [SemVer](https://semver.org/lang/es/).

## [1.2.0] - 2026-12-22

### Añadido

- **Icono y pantalla de carga propios**, en lugar de los de la plantilla de Expo, con versión monocroma para los iconos temáticos de Android.
- **Anillo de calorías** en Hoy, con los macros al lado.
- **Resumen al terminar un entreno** con ejercicios, series, volumen y récords, en lugar del aviso del sistema.
- **Modelos 3D animados:** una mancuerna al terminar un entreno, un trofeo si hay récord y una manzana en la bienvenida. Están hechos para la app (`tools/models`) y renderizados de antemano, así que no necesitan un motor 3D en el teléfono.
- **Animaciones con propósito:** barras de progreso, marcas de hábito, llama de la racha, filas que entran y salen del diario y de las series, avisos inferiores y gráfico semanal. Con «Reducir movimiento» activado en el sistema, la app salta al estado final.
- **Vibración breve** al completar un hábito, guardar una serie o terminar un entreno.

### Cambiado

- Los botones y las tarjetas de Hoy ceden al pulsarlos.
- La búsqueda muestra huecos con la forma de los resultados en vez de una rueda de carga.
- La pestaña activa usa un icono relleno, para distinguirla también sin el color.
- El resumen de un entreno dice «1 ejercicio» y «1 serie» en singular.

## [1.1.0] - 2026-12-21

### Añadido

- **Alimentos propios:** nombre, marca opcional, porción en gramos, mililitros, unidad o scoop (con su peso) y valores por 100 g/ml o por ración. Aparecen los primeros en el buscador, junto con tus favoritos, y siguen disponibles sin conexión.
- **Recetas y presets:** combinan alimentos de la API, propios y agua, cada uno en su unidad. Macros totales y por ración automáticos. Se añaden al diario en un toque o escaladas (0,5×, 1×, 1,5×, 2× o una cantidad a medida), con ajuste puntual de cada ingrediente.
- **Copia en el diario:** cada receta registrada guarda sus ingredientes, cantidades y valores. Editar o borrar la receta no cambia el historial.
- **Duplicar comidas:** un botón por comida y otro para el día entero copian el último día con registros (normalmente ayer), con opción de deshacer.
- **Cantidades por unidad:** los alimentos con porción conocida se registran también por raciones, unidades o scoops.
- **Idioma:** español e inglés, con detección inicial del idioma del sistema. Cambian textos, fechas, decimales y nombres del catálogo.
- **Apariencia:** tema claro, oscuro o del sistema y cinco colores de acento, todos con contraste WCAG AA comprobado en los tests.
- **Ajustes** (desde Perfil): idioma, tema, acento y copia de seguridad.
- **Copia de seguridad:** exportar todos los datos a un archivo JSON e importarlos. La importación se valida antes y es todo o nada.

### Cambiado

- **Entrenos:** el peso y las repeticiones que la v1.0.0 ya precargaba siguen ahora serie a serie lo que hiciste la última vez, y se actualizan al añadir cada una.
- Cambiar de comida una entrada del diario sin tocar la cantidad conserva sus nutrientes, aunque el alimento se haya actualizado.
- El dominio ya no contiene textos: devuelve claves que traduce la interfaz.

### Migración de datos

- Esquema SQLite v4 → v5, automático al abrir la app. Es una transacción: si algo falla, los datos quedan como estaban. Antes de migrar se guarda una copia local (`nutrifit-backup-v4.db`).
- No se pierde nada de la v1.0.0: diario, favoritos, entrenos, hábitos y perfil se conservan.

## [1.0.0] - 2026-12-21

Primera versión: perfil y calculadora, buscador de alimentos con modo offline, diario, escáner, suplementación orientativa, entrenos, hábitos con racha, resumen semanal y datos de ejemplo.

[1.2.0]: https://github.com/Maykel9600/nutri-fit-mobile/releases/tag/v1.2.0
[1.1.0]: https://github.com/Maykel9600/nutri-fit-mobile/releases/tag/v1.1.0
[1.0.0]: https://github.com/Maykel9600/nutri-fit-mobile/releases/tag/v1.0.0-preview
