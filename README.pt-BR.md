# Outburn

[English](README.md) | **Português** | [Español](README.es.md)

Você é um vampiro num conversível vermelho, dirigindo para o oeste nos últimos
minutos da noite. O sol está nascendo logo atrás. Se ele te alcançar, você
vira cinza.

Um jogo de navegador com estrada pseudo-3D. Todas as regras são escritas em
[Blood](https://github.com/anomalyco/blood) e compiladas para WebAssembly. O
desenho, o som e os controles são JavaScript puro.

**Jogar:** https://felipebossolani.github.io/outburn/?lang=pt-BR

![Um conversível vermelho foge do nascer do sol até a luz transformar o motorista em cinzas](docs/media/outburn.gif)

- Um número manda no jogo: a sua vantagem sobre o sol. O céu inteiro mostra
  isso, e o retrovisor também.
- Bolsas de sangue enchem o turbo. As arriscadas valem o dobro.
- **Estrada do Dia:** uma estrada sem fim por data, igual para todo mundo.
- **Rota da Noite:** 15 fases, uma bifurcação no fim de cada uma, 5 finais.
- Em português, inglês e espanhol. Dá para jogar no teclado ou com os dois
  polegares, com ou sem som.

## Controles

| Ação | Teclado | Toque |
|---|---|---|
| Virar | Esquerda / Direita ou A / D | Segure o lado esquerdo ou o direito |
| Acelerar | Cima ou W | Automático |
| Frear | Baixo ou S | Segure os dois lados |
| Turbo | Espaço ou Shift | Botão vermelho |
| Pausar, silenciar | P ou Esc, M | Botão de pausa |

Use `?seed=XXXX` para escolher a estrada e `?lang=` com `en`, `pt-BR` ou `es`
para escolher o idioma.

Para compilar e rodar os testes, veja o [README em inglês](README.md#build).

## Créditos

Criado por Felipe Bossolani:
[X](https://x.com/felipebossolani), [GitHub](https://github.com/felipebossolani).

Inspirado em OutRun, projetado por Yu Suzuki (1986). Sem vínculo com a Sega.

Licença MIT. Veja [LICENSE](LICENSE) e
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
