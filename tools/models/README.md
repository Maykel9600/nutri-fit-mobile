# Modelos 3D

`models.js` define la mancuerna, el trofeo y la manzana con [three.js](https://threejs.org) y renderiza una vuelta de cada uno. La app solo incluye el resultado (`assets/models/*.webp`), no three.js.

Para regenerarlos, en una carpeta temporal `TMP` fuera del proyecto:

```bash
npm install --prefix TMP three
pip install pillow
node tools/models/serve.mjs TMP TMP/frames
# abre http://127.0.0.1:4173 en un navegador; el servidor se cierra al terminar
python tools/models/pack.py TMP/frames assets/models
```
