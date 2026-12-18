# Biblioteca de editais

O app lê `index.json` (lista leve) e, quando a pessoa escolhe, `editais/<id>.json` (disciplinas e tópicos por cargo).

## Como entra um edital
1. Uma entrada em `fontes.json` com `url` (PDF do edital de abertura) ou `pagina` (página do concurso na banca).
2. O robô (`.github/workflows/catalogo.yml`) baixa o PDF, lê com o mesmo leitor do app e grava o resultado aqui.
3. Os textos extraídos e o relatório ficam no ramo `bastidores-textos`, para conferência.

Campos úteis: `cargos` (lista explícita, com `re` para achar o título do cargo no conteúdo programático) ou,
sem `cargos`, detecção automática pelos títulos "CARGO n:" com `filtro` (expressão dos cargos de interesse) e `nome` (nome quando há um só cargo).

## Atualizar em massa
- Varredura das bancas: workflow "Descobrir editais" (Cebraspe e FGV) → ramo `bastidores-descoberta`.
- `python3 tools/montar_fontes.py achados.json catalogo/fontes.json` acrescenta os concursos de interesse.

Editais são atos oficiais (Lei 9.610/98, art. 8º, IV); guardamos só o conteúdo programático e o link da fonte.
