# NutriFit

App móvil (Android e iOS) de **nutrición, suplementación orientativa, entrenamientos y hábitos diarios**, construida con React Native + Expo como MVP de portfolio en 7 días.

> ⚠️ NutriFit ofrece información **educativa y orientativa**. No sustituye el asesoramiento médico ni nutricional profesional (médico, dietista-nutricionista o farmacéutico).

## Estado

| Día | Hito | Estado |
|---|---|---|
| 1 | Base del proyecto, DB con migraciones, fórmulas con tests, calculadora de perfil | ✅ |
| 2 | Capa de alimentos (Open Food Facts / USDA) con caché SQLite, modo offline y buscador paginado | ✅ |
| 3 | Diario de comidas, favoritos, recientes y escáner de código de barras | ✅ |
| 4 | Suplementación, checklist de hábitos y racha | ✅ |
| 5 | Tracker de entrenamientos | ✅ |
| 6 | Resumen semanal y datos demo | ✅ |
| 7 | QA, capturas, APK de preview | ✅ |

La versión actual es la **1.4.0**: los cambios de cada versión están en el [CHANGELOG](CHANGELOG.md).

## Funcionalidades

- **Peso, medidas y gasto medido:** tendencia suavizada, ritmo semanal y peso objetivo. Con 14 días de datos calcula el gasto real a partir del diario y la báscula, con su margen de error, y propone un objetivo que solo se aplica si se acepta ([cómo funciona](docs/v1.4.0-comparativa.md)).
- **Rutinas y progresión:** rutinas propias o desde 5 plantillas, con sugerencia explicada de peso y repeticiones, descanso entre series, evolución por ejercicio y series semanales por músculo.
- **Lista de la compra** generada desde el plan de comidas, con cantidades sumadas, para compartir.
- **Entrada rápida, fibra y ayuno nocturno** (solo adultos, con precauciones), y exportación a CSV de diario, entrenos y medidas.
- **Plan de comidas orientativo:** reparte el objetivo del perfil en 3–5 comidas (definición, mantenimiento o volumen) con alimentos propios, recetas, favoritos, cacheados y 53 básicos incluidos. Explica qué aporta cada alimento, permite sustituirlo por un equivalente de macros, fijar comidas o recetas, filtrar (sin gluten, sin lactosa, vegetariano) y pasar una comida o el día al diario ajustando cantidades. Es determinista y funciona sin conexión ([diseño](docs/v1.3.0-plan.md)).
- **Alimentos propios:** nombre, marca opcional, porción en g, ml, unidad o scoop (con su peso) y valores por 100 g/ml o por ración. Salen los primeros en el buscador, también sin conexión.
- **Recetas y presets:** varios ingredientes, cada uno en su unidad, con macros totales y por ración. Se añaden en un toque o escaladas (0,5×, 1×, 1,5×, 2× o a medida), y se puede ajustar un ingrediente solo para ese registro. El diario guarda una copia completa: editar la receta no cambia el historial.
- **Duplicar comidas:** copia una comida o el día entero desde el último día con registros, con «Deshacer».
- **Español e inglés:** se detecta el idioma del sistema y se puede cambiar en Ajustes. Números, fechas y unidades siguen el idioma.
- **Tema claro, oscuro o del sistema** y cinco colores de acento. Se leen antes del primer render, así que la app no se pinta con el tema equivocado (la pantalla de carga nativa sí sigue siempre el tema del sistema).
- **Copia de seguridad:** exporta e importa todos los datos en JSON desde Ajustes. También exporta hojas de cálculo en CSV.
- **Perfil y calculadora:** TMB con Mifflin-St Jeor, TDEE por nivel de actividad y reparto de macros según objetivo (definición −20 %, mantenimiento, volumen +10 %). Vista previa en vivo mientras se escribe, validación con mensajes claros y coma decimal.
- **Salvaguardas:** suelo calórico orientativo, peso de referencia para la proteína con IMC ≥ 30 y avisos para menores de edad.
- **Suplementación orientativa:** proteína diaria, creatina monohidrato, cafeína (con tope de 400 mg/día) e hidratación, con dosis, momento, nivel de evidencia y precauciones. Pantalla propia con aviso médico siempre visible, registro de la creatina de hoy (con su racha) y progreso del agua.
- **Hábitos diarios:** agua, pasos, sueño, creatina y entreno. Los de cantidad tienen barra de progreso, botones ± y valor escrito a mano (coma decimal, con límites razonables). El objetivo de agua se personaliza con el peso (35 ml/kg). Se pueden editar los últimos 7 días, y los cambios se ven al instante (actualización optimista con *rollback*).
- **Racha:** un día cuenta si cumples al menos el 80 % de los hábitos (4 de 5). El día de hoy sin terminar no rompe la racha. Se muestran la racha actual, la mejor, una tira de 7 días y la racha individual de cada hábito. La pestaña «Hoy» resume hábitos y racha.
- **Buscador de alimentos:** Open Food Facts (o USDA) con búsqueda con *debounce*, scroll infinito, código de barras escrito a mano, valores por 100 g y por ración, favoritos y búsquedas recientes.
- **Modo offline:** las búsquedas se guardan 24 h en SQLite; sin conexión se reutiliza la caché (aunque haya caducado) o se busca en los alimentos ya vistos, con un aviso visible.
- **Diario de comidas:** desayuno, comida, merienda y cena con totales del día frente a tus objetivos (kcal, proteína, carbohidratos y grasa), navegación por días y aviso al pasarte del objetivo. Cada entrada se puede editar (cantidad o comida) o eliminar con confirmación.
- **Añadir alimentos:** cantidades rápidas (ración de la fuente, 50–200 g) o gramos a mano con coma decimal y validación (1–2000 g), con vista previa de nutrientes. Los «usados recientemente» aparecen al abrir el buscador.
- **Escáner de código de barras:** `expo-camera` (EAN-13, EAN-8, UPC-A y UPC-E), permiso explicado antes de pedirlo, linterna y opción de escribir el código si no hay cámara o el producto no está en la base.
- **Tracker de entrenamientos:** catálogo de 28 ejercicios por grupo muscular (búsqueda sin tildes y filtro), ejercicios propios con validación de duplicados, y series de peso × repeticiones (o minutos en cardio) con coma decimal y validación. El peso y las repeticiones de cada serie se precargan con los de la última vez.
- **Récords y métricas:** 1RM estimado (Epley) para detectar récords personales frente al historial, volumen total, duración, entrenos y series de la semana. «Repetir último» copia el entreno anterior como punto de partida. Al terminar, se marca solo el hábito «Entreno completado»; si borras el único entreno completado del día, se desmarca.
- **Resumen semanal:** navegación por semanas (de lunes a domingo), KPIs de media de kcal y proteína frente al objetivo, entrenos con volumen y días con hábitos cumplidos. Incluye un gráfico de barras de kcal por día con línea de objetivo (al tocar una barra se ve el detalle de ese día), una tabla día a día como vista accesible y hasta 4 conclusiones accionables (por ejemplo, el volumen frente a la semana anterior). Las medias solo cuentan días cerrados con registros: un día sin apuntar no es un día de 0 kcal, y hoy aparece «en curso» sin penalizar. Acceso desde la pestaña «Hoy».
- **Datos de ejemplo:** desde Perfil se cargan 13 días deterministas (semilla fija) de comidas escaladas a tu objetivo, 4 entrenos por semana con sobrecarga progresiva y hábitos realistas. Nunca pisan tus datos: se saltan los días que ya tienen registros, y se quitan con un botón (los ids `demo-*` y `is_demo` permiten borrar solo lo generado).

## Stack

| Pieza | Elección |
|---|---|
| Framework | Expo SDK 58 · React Native 0.88 · TypeScript (strict) |
| Navegación | Expo Router (rutas por archivos en `src/app`, `typedRoutes`) |
| Persistencia | `expo-sqlite` con migraciones versionadas (`PRAGMA user_version`) |
| Estado | Zustand (estado local) · TanStack Query (datos remotos) |
| Animación | Reanimated 4 (`src/ui/motion.ts`: tiempos y curvas) · `react-native-svg` · `expo-haptics` · modelos 3D pre-renderizados en WebP con `expo-image` ([cómo se generan](tools/models/README.md)) |
| Validación | Zod |
| Escáner | `expo-camera` |
| Tests | Jest (`jest-expo`) |

## Arquitectura

```
src/
├─ app/            Rutas (pantallas finas que solo montan features)
├─ features/       UI, hooks y estado por funcionalidad (profile, foods, diary…)
├─ domain/         TypeScript puro: fórmulas y reglas de negocio, 100 % testeable
├─ data/
│  ├─ db/          Cliente SQLite y migraciones
│  ├─ repositories/ Acceso a datos (SQLite / APIs) detrás de interfaces
│  ├─ api/         Clientes HTTP de Open Food Facts y USDA + mappers con tests
│  └─ backup/      Exportar e importar los datos en JSON
├─ i18n/           Diccionarios ES/EN tipados y formatos de números, fechas y unidades
├─ state/          Ajustes (idioma, tema, acento) persistidos
├─ ui/             Design tokens, temas y componentes reutilizables
└─ lib/            Utilidades y variables de entorno
```

**Regla de dependencias:** `app → features → (domain | data)`, `data → domain` y `domain → nada`. Las pantallas nunca llaman a `fetch` ni a SQL directamente.

### Modelo de datos (SQLite, migraciones v1–v7)

| Tabla | Propósito |
|---|---|
| `profile` | Perfil del usuario (una sola fila) |
| `foods` | Alimentos cacheados de OFF / USDA / propios, valores por 100 g o ml, favoritos y recientes. La v5 añade la unidad de la porción y `archived` (borrar un alimento propio lo oculta, sin romper el historial) |
| `search_cache` | Búsqueda (fuente + texto + página) → ids de alimentos y si hay más páginas (TTL 24 h, modo offline). La v2 añade `source`, `query`, `page` y `has_more` |
| `meal_entries` | Diario por día local (`YYYY-MM-DD`) y comida; guarda una copia de los macros de esa cantidad para que el histórico no cambie si el alimento se actualiza. La v5 añade la cantidad tal como se escribió y `snapshot`, la copia en JSON de una receta con todos sus ingredientes |
| `recipes`, `recipe_ingredients` | Recetas (v5): raciones e ingredientes que apuntan a `foods`, en su unidad y en la unidad base |
| `diet_prefs`, `diet_plan_meals`, `diet_plan_items` | Plan de comidas (v6): fase, número de comidas y filtros; comidas y elementos del plan, que apuntan a `foods` o `recipes`. La v6 añade también la aptitud dietética en `foods` (nulo = no consta) y `pinned` en `recipes` |
| `exercises`, `workout_sessions`, `workout_sets` | Entrenamientos: catálogo base + ejercicios propios (v3), sesiones con inicio/fin y series |
| `routines`, `routine_exercises` | Rutinas (v7): ejercicios en orden con series y rango de repeticiones. `workout_sessions.routine_id` recuerda con cuál se hizo cada entreno |
| `body_logs`, `fasts`, `shopping_items` | Peso y medidas por día, ayunos (solo uno en curso, por índice único) y lista de la compra (v7) |
| `habits`, `habit_logs` | Hábitos genéricos (booleanos o de cantidad) y su registro diario. La v4 añade `is_demo` (si editas un día demo, el registro pasa a ser tuyo) y un índice `(date, kcal)` en `meal_entries` para los totales por rango |

Los objetivos de calorías y macros no se guardan: se calculan desde el perfil (que incluye el gasto medido, si se aceptó) con funciones puras. Idioma, tema y acento se guardan aparte, en `expo-sqlite/kv-store`, que se puede leer de forma síncrona al arrancar.

**Migraciones:** cada una es una transacción y, antes de actualizar una base con datos, se copia a `nutrifit-backup-v<versión>.db`. `migrateV5.test.ts` crea una base de la v1.0.0 en SQLite real y comprueba que la v5 conserva todas las filas; `migrateV6.test.ts` y `migrateV7.test.ts` hacen lo mismo desde la 1.1.0/1.2.0 y la 1.3.0.

## APIs

| API | Uso | Clave |
|---|---|---|
| [Open Food Facts](https://openfoodfacts.github.io/openfoodfacts-server/api/) | Búsqueda por texto con [search-a-licious](https://search.openfoodfacts.org/docs) (`search.openfoodfacts.org/search`) y por código de barras (`/api/v2/product/{code}`) | No (exige User-Agent propio) |
| [USDA FoodData Central](https://fdc.nal.usda.gov/api-guide) | Fuente alternativa (`/fdc/v1/foods/search`) | Sí (`DEMO_KEY` para pruebas) |

La fuente se elige con `EXPO_PUBLIC_FOOD_SOURCE` (`off` o `usda`). Ambas implementan la misma interfaz `FoodDataSource`; el repositorio añade la caché y el modo offline sin saber de qué API vienen los datos.

Notas:
- El antiguo `/cgi/search.pl` de OFF responde 503 sin sesión, por eso la búsqueda usa search-a-licious.
- `DEMO_KEY` de USDA tiene un límite bajo de peticiones por hora; para uso real pide una clave gratuita en [api.data.gov](https://api.data.gov/signup/). Un 429 se muestra como «Demasiadas búsquedas seguidas» y no se reintenta.
- La energía se toma en kcal y, si solo viene en kJ, se convierte (÷ 4,184). Se descartan productos sin nombre, sin energía o con más de 900 kcal/100 g.

## Cómo ejecutarlo

Requisitos: Node 22.13+ y, para Android, Android Studio con un emulador. En iOS sin Mac, usa Expo Go en un iPhone o un build de EAS.

```bash
npm install
cp .env.example .env      # opcional: ver «Variables de entorno»
npm run android           # emulador Android
npm start                 # QR para Expo Go (Android / iOS)
```

### Variables de entorno

La configuración local va en un archivo `.env` en la raíz, que **no se sube al repositorio** (está en `.gitignore`). Parte de la plantilla:

```bash
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
```

| Variable | Valores | Por defecto |
|---|---|---|
| `EXPO_PUBLIC_FOOD_SOURCE` | `off` (Open Food Facts, sin clave) o `usda` | `off` |
| `EXPO_PUBLIC_USDA_API_KEY` | Tu clave gratuita de [api.data.gov](https://api.data.gov/signup/) | `DEMO_KEY` (límite bajo) |

Reinicia Metro con `npx expo start --clear` después de cambiarlas. Las variables `EXPO_PUBLIC_*` se incluyen en el bundle de la app: no pongas ahí nada que deba ser secreto. Para los builds de EAS, se definen en el bloque `env` del perfil en `eas.json` o como variables del proyecto en EAS.

> `expo-camera` y `expo-sqlite` funcionan en Expo Go. Si añades una librería nativa que no esté en Expo Go, necesitarás un development build (`npx expo run:android` o `eas build --profile development`).

### APK de preview (Android)

**En la nube con EAS** (necesita una cuenta gratuita de Expo):

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview   # genera un .apk instalable
```

El perfil `preview` de [`eas.json`](eas.json) genera un APK de distribución interna (Open Food Facts como fuente). `production` genera un AAB para Google Play.

**En local** (Android Studio con JDK 17+; la primera vez Gradle descarga el NDK):

```bash
npx expo prebuild --platform android      # genera android/ (no se versiona: CNG)
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64
# → android/app/build/outputs/apk/release/app-release.apk
adb install -r app/build/outputs/apk/release/app-release.apk
```

> **Windows:** si el proyecto está en una ruta larga, CMake falla con `CXX1428 … prefab_command.bat` (límite de 260 caracteres de Windows). Clona el repo en una ruta corta, por ejemplo `C:\dev\nutri-fit-mobile`. Una unidad virtual con `subst` no sirve: el autolinking de Expo resuelve las rutas reales. El plugin `plugins/with-short-cmake-paths.js` (pasa `-DCMAKE_OBJECT_PATH_MAX=240` a CMake) ya da margen extra para las rutas de los objetos nativos.

> El APK local va firmado con la clave de depuración: sirve para probar y enseñar la app, no para publicarla en Google Play.

### Calidad

```bash
npm test             # unitarios y de integración con SQLite real (Node 22.13+)
npm run typecheck    # TypeScript
npm run lint         # ESLint (config de Expo)
```

## Capturas

Tomadas del APK de release en un emulador Android (Pixel, API 36) con los datos de ejemplo cargados.

| Hoy | Buscador | Diario |
|---|---|---|
| <img src="docs/screenshots/01-hoy.png" width="240" alt="Pantalla Hoy con calorías, macros, hábitos, entreno y resumen semanal"> | <img src="docs/screenshots/03-buscador.png" width="240" alt="Buscador de alimentos de Open Food Facts con macros por 100 g"> | <img src="docs/screenshots/02-diario.png" width="240" alt="Diario de comidas con totales frente al objetivo"> |

| Hábitos y racha | Entrenos | Detalle de entreno |
|---|---|---|
| <img src="docs/screenshots/05-habitos.png" width="240" alt="Hábitos diarios con racha y tira de 7 días"> | <img src="docs/screenshots/06-entrenos.png" width="240" alt="Historial de entrenos con volumen y duración"> | <img src="docs/screenshots/07-entreno-detalle.png" width="240" alt="Detalle de un entreno con series y récords"> |

| Resumen semanal | Suplementación | Perfil |
|---|---|---|
| <img src="docs/screenshots/08-resumen-semanal.png" width="240" alt="Resumen semanal con gráfico de calorías por día y objetivo"> | <img src="docs/screenshots/09-suplementos.png" width="240" alt="Pauta orientativa de suplementación con aviso médico"> | <img src="docs/screenshots/04-perfil.png" width="240" alt="Calculadora de perfil con TMB, TDEE y macros"> |

**Novedades de la 1.1.0** (tema claro, acentos e inglés):

| Añadir una receta | Ajustes | Diario en inglés |
|---|---|---|
| <img src="docs/screenshots/10-receta.png" width="240" alt="Receta escalada a 1,5 raciones con ajuste de cada ingrediente"> | <img src="docs/screenshots/11-ajustes.png" width="240" alt="Ajustes de idioma, tema, color de acento y copia de seguridad"> | <img src="docs/screenshots/12-diario-en.png" width="240" alt="Diario en inglés con tema oscuro, acento rosa y botones para copiar comidas"> |

**Novedades de la 1.2.0:**

| Entreno completado |
| --- |
| <img src="docs/screenshots/13-entreno-completado.png" width="240" alt="Resumen al terminar un entreno con un trofeo 3D, series, volumen y récord personal"> |

**Novedades de la 1.3.0** (plan de comidas):

| Propuesta | Sustituir | Añadir al diario |
|---|---|---|
| <img src="docs/screenshots/14-plan.png" width="240" alt="Plan de comidas con totales frente al objetivo y el motivo de cada alimento"> | <img src="docs/screenshots/15-sustituir.png" width="240" alt="Equivalentes de un alimento con la cantidad ajustada y la diferencia de macros"> | <img src="docs/screenshots/16-plan-diario.png" width="240" alt="Revisión de cantidades antes de añadir una comida del plan al diario"> |

**Novedades de la 1.4.0:**

| Peso y gasto medido | Rutina con descanso | Lista de la compra |
|---|---|---|
| <img src="docs/screenshots/17-progreso.png" width="240" alt="Tendencia de peso con objetivo y propuesta de calorías según el gasto medido"> | <img src="docs/screenshots/18-rutina.png" width="240" alt="Entreno desde una rutina con series objetivo, peso sugerido y cuenta atrás de descanso"> | <img src="docs/screenshots/19-compra.png" width="240" alt="Lista de la compra por secciones generada desde el plan de comidas"> |

## Aviso

Las fórmulas y pautas de suplementación son estimaciones generales para adultos sanos y se muestran con fines educativos. Consulta con un profesional sanitario antes de cambiar tu dieta o tomar suplementos.
