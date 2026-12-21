// Windows limita las rutas a 260 caracteres (248 en carpetas) y el ninja del SDK de Android
// no admite rutas largas. Los módulos nativos (reanimated, gesture-handler…) generan objetos
// con la ruta completa del código anidada, y la compilación falla con «mkdir … No such file».
// Con CMAKE_OBJECT_PATH_MAX=240, CMake sustituye esas carpetas por un hash corto. Ojo: solo
// acorta si la versión acortada (carpeta base + hash de 32 + nombre) cabe en el máximo, así que
// un valor muy bajo (p. ej. 128) no acorta nada. React Native fija 1024 por defecto.
// En macOS/Linux no cambia nada que importe.
const { withAppBuildGradle, withProjectBuildGradle } = require('expo/config-plugins');

const MARKER = '// nutrifit:short-cmake-paths';
const SNIPPET = `
${MARKER}
subprojects { project ->
  ['com.android.application', 'com.android.library'].each { pluginId ->
    project.plugins.withId(pluginId) {
      project.android.defaultConfig.externalNativeBuild.cmake.arguments('-DCMAKE_OBJECT_PATH_MAX=240')
    }
  }
}
`;

// La app no pasa por el bloque `subprojects`: se añade en finalizeDsl, el mismo punto en el que
// el plugin de React Native completa sus argumentos de CMake.
const APP_SNIPPET = `
${MARKER}
androidComponents {
  finalizeDsl { ext ->
    ext.defaultConfig.externalNativeBuild.cmake.arguments.add('-DCMAKE_OBJECT_PATH_MAX=240')
  }
}
`;

module.exports = function withShortCmakePaths(config) {
  config = withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language === 'groovy' && !cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += SNIPPET;
    }
    return cfg;
  });
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language === 'groovy' && !cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += APP_SNIPPET;
    }
    return cfg;
  });
};
