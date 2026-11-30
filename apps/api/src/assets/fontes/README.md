# Inter para as artes do Marketing (T31a)

O resvg (artes renderizadas no servidor) lê TTF, não WOFF2. Estes arquivos são os mesmos subsets
latinos de `libs/ui/styles/fonts/inter` (pesos 400, 600 e 700), convertidos para TTF com
[`fontverter`](https://www.npmjs.com/package/fontverter) 2.0.0 (`convert(woff2, 'sfnt')`), sem outra
mudança. Licença: SIL Open Font License 1.1, em [`LICENSE.txt`](LICENSE.txt).

Ao atualizar a Inter da `libs/ui`, converta de novo.
