# Outburn

[English](README.md) | [Português](README.pt-BR.md) | **Español**

Eres un vampiro en un descapotable rojo y conduces hacia el oeste en los
últimos minutos de la noche. El sol sale a tu espalda. Si te alcanza, te
conviertes en ceniza.

Un juego de navegador con carretera pseudo-3D. Todas las reglas están escritas
en [Blood](https://github.com/anomalyco/blood) y compiladas a WebAssembly. El
dibujo, el sonido y los controles son JavaScript puro.

**Jugar:** https://felipebossolani.github.io/outburn/?lang=es

![Un descapotable rojo huye del amanecer hasta que la luz convierte al conductor en ceniza](docs/media/outburn.gif)

- Un número manda en el juego: tu ventaja sobre el sol. Lo muestra todo el
  cielo, y también el retrovisor.
- Las bolsas de sangre llenan el turbo. Las arriesgadas valen el doble.
- **Ruta del Día:** una carretera sin fin por fecha, igual para todos.
- **Viaje Nocturno:** 15 etapas, una bifurcación al final de cada una, 5 finales.
- En español, inglés y portugués. Se juega con teclado o con los dos pulgares,
  con o sin sonido.

## Controles

| Acción | Teclado | Pantalla táctil |
|---|---|---|
| Girar | Izquierda / Derecha o A / D | Mantén pulsado el lado izquierdo o el derecho |
| Acelerar | Arriba o W | Automático |
| Frenar | Abajo o S | Mantén pulsados los dos lados |
| Turbo | Espacio o Shift | Botón rojo |
| Pausa, silencio | P o Esc, M | Botón de pausa |

Usa `?seed=XXXX` para elegir la carretera y `?lang=` con `en`, `pt-BR` o `es`
para elegir el idioma.

Para compilar y ejecutar las pruebas, consulta el [README en inglés](README.md#build).

## Créditos

Creado por Felipe Bossolani:
[X](https://x.com/felipebossolani), [GitHub](https://github.com/felipebossolani).

Inspirado en OutRun, diseñado por Yu Suzuki (1986). Sin relación con Sega.

Licencia MIT. Consulta [LICENSE](LICENSE) y
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
