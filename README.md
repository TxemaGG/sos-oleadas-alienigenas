# SoS — Sobrevive a las oleadas alienígenas

Shooter en primera persona para el navegador hecho con [Three.js](https://threejs.org/) y
[Vite](https://vite.dev/). Resiste oleadas de alienígenas cada vez más duras en una arena con
plataformas, rampas, pasillos y barriles explosivos, al atardecer.

**▶ Jugar:** https://txemagg.github.io/sos-oleadas-alienigenas/

## Características

- Tres armas (fusil, escopeta y fusil de precisión con zoom), recarga y tiros a la cabeza.
- Cinco tipos de alienígena, cada uno con su comportamiento (cuerpo a cuerpo, a distancia,
  acorazado, jefe cada cinco oleadas) y búsqueda de camino A* por el mapa.
- Mapa con alturas: plataformas, rampas, escaleras y barriles explosivos con reacción en cadena.
- Rachas con multiplicador de puntos, botiquines, munición ilimitada temporal y récord por
  dificultad.
- Tres niveles de dificultad y opciones de sombras, campo de visión, sensibilidad y volumen.
- Todo el arte son formas geométricas y todo el sonido está sintetizado: sin archivos externos.

## Controles

| Tecla | Acción |
|---|---|
| `W` `A` `S` `D` | Moverse |
| Ratón | Mirar |
| Clic izquierdo | Disparar (mantener = ráfaga) |
| Clic derecho | Zoom (fusil de precisión) |
| `1` `2` `3` / rueda · `Q` | Cambiar de arma · arma anterior |
| `R` | Recargar |
| `Shift` | Correr |
| `Espacio` | Saltar |
| `M` | Silenciar |
| `Esc` | Pausa |

## Desarrollo

Requiere Node.js 20 o superior.

```bash
npm install
npm run dev        # servidor de desarrollo en http://localhost:5173
npm test           # tests unitarios (Vitest)
npm run test:e2e   # pruebas de humo en Chromium (Playwright)
npm run build      # build de producción en dist/
```

Para las pruebas de humo, la primera vez hay que descargar el navegador con
`npx playwright install chromium`. Añadiendo `?debug` a la URL se muestran los FPS y otros datos.

Cada push a `main` ejecuta las pruebas en GitHub Actions y, si pasan, publica el juego en
GitHub Pages.

## Licencia

[MIT](LICENSE) © 2026 TxemaGG
