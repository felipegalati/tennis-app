# Tennis Score — Sistema de Placar ao Vivo

Projeto de uso pessoal

Sistema de placar de tênis em tempo real via WebSocket. Funciona em rede local
sem necessidade de internet (exceto para a livestream em si).

## Estrutura

```
tennis-score/
├── server.js          ← servidor Node.js (WebSocket + HTTP)
├── package.json
└── public/
    ├── index.html     ← página inicial com links
    ├── control.html   ← interface do controlador (celular/tablet)
    ├── overlay.html   ← overlay transparente para OBS
    └── display.html   ← placar fullscreen para TV/painel
```

## Instalação e uso

### 1. Instalar dependências (só na primeira vez)
```bash
npm install
```

### 2. Iniciar o servidor
```bash
npm start
```

O terminal vai mostrar os endereços de acesso, ex:
```
Tennis Score Server rodando!

   Controle:     http://localhost:3000/control
   Rede local:   http://192.168.x.x:3000/control
   OBS overlay:  http://localhost:3000/overlay
   Painel TV:    http://192.168.x.x:3000/display
```

### 3. Abrir cada cliente

| Dispositivo     | URL                                    |
|-----------------|----------------------------------------|
| Controlador     | `http://192.168.x.x:3000/control`     |
| OBS (Browser Source) | `http://localhost:3000/overlay`   |
| TV / painel     | `http://192.168.x.x:3000/display`     |

> Troque `192.168.x.x` pelo IP exibido no terminal.

## Configuração OBS

1. Crie uma cena nova (ex: "Live Tênis")
2. Adicione a câmera como fonte de vídeo
3. Adicione **Navegador (Browser Source)**:
   - URL: `http://localhost:3000/overlay`
   - Largura: `1920` · Altura: `1080`
   - Marcar: "Atualizar navegador quando a cena se tornar ativa"
4. O Browser Source deve ficar **acima** da câmera na lista de fontes

## Painel na quadra (TV/HDMI)

1. Conecte a TV ao PC via HDMI
2. Windows: `Win + P` → Estender
3. Mova o Chrome para a TV
4. Acesse `http://localhost:3000/display`
5. Pressione `F11` para fullscreen
6. Desative o desligamento automático da tela: Configurações → Energia → Nunca

## Ações do controlador

| Botão           | Ação                              |
|-----------------|-----------------------------------|
| Nome do jogador | Clique para marcar ponto          |
| ↩ Desfazer      | Desfaz o último ponto marcado     |
| ⇄ Saque         | Alterna quem está sacando         |
| ✕ Reset         | Reinicia a partida do zero        |

## Regras implementadas

- Pontuação: 0 / 15 / 30 / 40 / Vantagem
- Deuce e Vantagem
- Games e Sets (melhor de 3 sets)
- Tiebreak no 6x6
- Alternância automática de saque a cada game
- Alternância de saque a cada 2 pontos no tiebreak
