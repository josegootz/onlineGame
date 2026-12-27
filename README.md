# TRAZO

Juego de lógica minimalista de **un solo trazo** (camino hamiltoniano sobre grilla).

## Reglas

- Conecta **todos los puntos** del tablero en una sola línea continua.
- Muévete en direcciones ortogonales (arriba, abajo, izquierda, derecha) sin pasar dos veces por el mismo punto.
- En niveles avanzados aparecen **puntos objetivo** (donde debe terminar el trazo) y **muros** (segmentos bloqueados entre dos puntos).

## Controles

- **Mouse / Táctil:** Arrastra desde el punto activo o haz clic en puntos adyacentes. Vuelve hacia atrás o toca un punto ya visitado para retroceder.
- **Teclado:** Flechas o `WASD` para moverte, `Z` / `Backspace` para deshacer, `R` para reiniciar, `H` para pista, `[` y `]` para cambiar de nivel.

## Características

- **15 niveles progresivos** con soluciones verificadas matemáticamente (de 3×3 a 6×6).
- **Modo Zen** con generador procedural de tableros aleatorios verificados.
- **Audio minimalista** sintetizado con Web Audio API (escala pentatónica) y tema claro/oscuro.
- **Sin dependencias ni compilación:** HTML, CSS y JavaScript modular puro.

## Ejecutar en local

Sirve la carpeta con cualquier servidor estático (por ejemplo):

```bash
python3 -m http.server 8080
```

Luego abre `http://localhost:8080` en tu navegador.
