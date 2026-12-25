# IFC Visita 3D

Caminhar por dentro de modelos IFC no navegador, como num jogo. Os arquivos são lidos só no aparelho e não são enviados.

Página: https://projestrutural.github.io/ifc-visita-3d/

## Recursos
- Andar com teclado e mouse ou com os controles de toque; 3ª pessoa com 14 personagens.
- Portas de giro, de correr, de enrolar e de elevador; catracas, cancelas, balcões com tampo que levanta e shafts que só mostram o interior.
- Elevadores, escadas, mapa com mudança de posição e menu de pavimentos.
- Passeio sem fim, até alguém interromper: ambientes, pavimentos, escada, elevador, cobertura e voo, mostrando sol, acabamentos, pessoas, personagens, Raio X, medidas e comentários (`src/lib/visit/roam.ts`).
- Raio X, acabamentos, sol por cidade e hora.
- Incluir e excluir modelos IFC durante a visita.

## Rodar no computador
```
npm install
npm run dev
```

## Organização
- `src/lib/visit/`: a visita (cena, movimento, portas, elevadores, passeio). Não depende da página.
- `src/VisitBar.tsx`, `src/Minimap.tsx`, `src/SunPanel.tsx`: a interface da visita.
- `src/pagina/`: a página própria deste repositório (abrir arquivos, medir a fluidez).
- `src/viewer.ts` e os demais arquivos de `src/`: vindos do IFC Merger Fragments.

## Como unir ao IFC Merger Fragments
Os caminhos em `src/` são os mesmos do aplicativo principal; a visita partiu do commit `56389ed` dele.
1. Copiar `src/lib/visit/`, `src/VisitBar.tsx`, `src/Minimap.tsx` e `src/SunPanel.tsx`.
2. Levar para `src/viewer.ts` do aplicativo os métodos `startVisit`, `growVisit`, `shrinkVisit` e `endVisit` e o que eles usam. Não substituir o arquivo inteiro: o do aplicativo continuou evoluindo.
3. Levar de `src/styles.css` as regras `.visit*` e `.v-*`.
4. Em `src/pagina/main.tsx` está o exemplo de uso (abrir, incluir, excluir e sair da visita).

## Créditos
Personagens: Microsoft Rocketbox, licença MIT, Copyright (c) 2020 Microsoft (ver `THIRD_PARTY.md`). https://github.com/microsoft/Microsoft-Rocketbox

## Tour virtual (ligação com o IFC Merger)
O botão **Tour virtual** do [IFC Merger · Fragments](https://github.com/projestrutural/ifc-merger-fragments) abre esta página com `?tour=<id>`. Os modelos já convertidos vêm pelo armazenamento do navegador (IndexedDB `ifc-tour`), porque os dois aplicativos ficam no mesmo endereço (`projestrutural.github.io`). Nada passa pela internet.
O formato está em `src/lib/visit/tour-link.ts`, igual a `src/lib/tour-link.ts` do IFC Merger: mude os dois juntos. Sem `?tour`, a página abre arquivos IFC sozinha.

### Dentro do IFC Merger (servidor da empresa)
Quando o IFC Merger é aberto pelo servidor da empresa (pasta `servidor/` dele), o Tour virtual abre dentro da própria tela, com `&dentro=1`. As duas páginas conversam por `postMessage` (tipos `FromVisit` e `ToVisit` em `tour-link.ts`): a visita avisa o que está mostrando (`VisitState`) e mostra o que o apresentador vê. O link de vista, o código de acesso e os participantes ficam no IFC Merger. Aberta sozinha, a visita não muda. Pelo mesmo caminho, quem abriu o mesmo link se vê e conversa (`src/lib/visit/guests.ts`, `src/MeetPanel.tsx`, `src/pagina/useMeet.ts`); a conexão fica no IFC Merger.

## Vizinhança

`src/lib/visit/city.ts` mostra a cidade em volta do modelo: a cidade 3D fotorrealista do Google (pela Map Tiles API ou pelo Cesium ion, com a chave que o IFC Merger guarda no navegador) ou volumes do OpenStreetMap sobre a imagem aérea da Esri. Nada é copiado nem guardado; os créditos ficam na tela. O pacote do tour leva, em `site`, o ponto do mapa (`x`, `y`) e a altura já encaixada no IFC Merger (`zero`).

## Texturas

`texturas/lista.json` traz as texturas oferecidas em Acabamentos: código, nome, elementos em que aparecem e metros cobertos por uma peça. Elas vêm de [Poly Haven](https://polyhaven.com) (`ph`) e [ambientCG](https://ambientcg.com) (`acg`), ambos de uso livre (CC0). `scripts/texturas.mjs` copia os arquivos para o site quando a página é publicada no GitHub; durante a visita nada é pedido a esses sites. Uma textura que não puder ser copiada simplesmente não aparece no menu.
