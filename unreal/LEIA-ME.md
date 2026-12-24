# Tour virtual com o Unreal Engine 5.9 no navegador

Recurso Premium e experimental. O Tour virtual continua como está; o botão **Unreal** abre a mesma cena em outra aba, desenhada pelo Unreal.

> **Ainda não foi compilado.** O código foi escrito sem acesso ao Unreal, que só gera esta versão no Windows. Espere acertar detalhes na primeira compilação.

## Como funciona

1. O Tour virtual grava no navegador a cena como está (formas, acabamentos, sol, ponto de vista).
2. A aba do Unreal lê essa cena (`web/cena.js` → `TourCena.cpp`). Nada passa pela internet, e o mesmo motor serve a todos os modelos.
3. O IFC Merger mostra o botão a todos quando encontra `ifc-tour.json` em `https://projestrutural.github.io/ifc-tour-unreal/`. Antes disso, só a equipe vê o botão.

A aba separada é necessária: o motor exige uma página isolada, o que não funciona dentro do quadro do IFC Merger.

## Como compilar (Windows)

1. Instale o Unreal Engine 5.9 pelo Epic Games Launcher, o Visual Studio com C++, o Git e o Node.
2. Instale o Emscripten na versão exata e saia da sessão do Windows depois:
   ```
   git clone https://github.com/emscripten-core/emsdk C:\emsdk
   cd C:\emsdk
   emsdk install 6.0.10
   emsdk activate 6.0.10 --permanent
   ```
3. Crie no GitHub o repositório `ifc-tour-unreal`, ligue o GitHub Pages nele (branch `main`) e clone.
4. Nesta pasta, no PowerShell:
   ```
   .\compilar.ps1 -Unreal "C:\Program Files\Epic Games\UE_5.9" -Repositorio "C:\projetos\ifc-tour-unreal"
   ```
5. No editor, confira **Project Settings → Platforms → Wasm (Web) → Inject Isolation Headers** ligado. O GitHub Pages precisa dele.
6. Envie o repositório ao GitHub.

O GitHub recusa arquivos acima de 100 MB; o script avisa se algum passar.

## Limites

- **Luz.** No navegador, o Unreal 5.9 usa o desenho para celular: sem Nanite, sombras virtuais, traçado de raios nem Lumen. A luz não rebate nas paredes como nas imagens calculadas.
- **Aparelhos.** Chrome ou Edge com placa de vídeo. No celular, a maioria não abre as texturas do pacote padrão.
- **Memória.** 4 GB no total. A cena leva até 420 MB; acima disso, as peças menores ficam de fora.
- **Ainda não tem:** pessoas, portas que abrem, raio X, elevadores, bate-papo e medidas.
- **Proteção.** O acesso Premium é conferido no botão. O motor é uma página pública, e quem tiver o endereço o abre, mas sem cena. Quando o motor for para um servidor próprio, o próprio servidor confere a conta.
