import type { ValueProblem } from "./convertRows";
import type { ReadProblem } from "./readTables";

const en = {
  drop: "Drop your files here, or click to choose them",
  addFiles: "Add files",
  formats:
    "Excel, CSV, TXT and ODS, also several at once. You can also paste cells copied from Excel.",
  pasted: "Pasted cells",
  template: "Download a template",
  templateFile: "template.xlsx",
  templateError: "The template could not be downloaded.",
  reading: "Reading the file…",
  remove: (name: string) => `Remove ${name}`,
  readProblem: {
    unsupported: "This file can't be read. Use Excel, CSV, TXT or ODS.",
    protected: "The file has a password. Remove it and add the file again.",
    quotes:
      "Some quotation marks are opened and never closed. Fix the file and add it again.",
    empty: "The file is empty.",
    tooLarge: "The file is larger than 20 MB.",
    tooManyRows: "The file has too many rows. Split it into smaller files.",
  } satisfies Record<ReadProblem, string>,
  required: "Required data",
  optional: "Optional data",
  typeHint: {
    text: "",
    number: "number",
    date: "date",
    boolean: "yes or no",
  },
  inColumn: (column: string) => `column ${column}`,
  toCheck: (column: string) => `column ${column}, check it`,
  missing: "choose its column",
  absent: "not in the file",
  howTo:
    "Above each column, choose what it contains. Untick the rows you don't want to import. If the column names are on another row, click its number.",
  column: (letters: string) => `Column ${letters}`,
  row: (line: number) => `Row ${line}`,
  headerRow: "The column names are here",
  noHeaderRow: "There are no column names",
  importRow: (line: number) => `Import row ${line}`,
  importAll: "Import all rows",
  notImported: "Not imported",
  nowIn: (field: string, column: string) => `${field} (now in ${column})`,
  guessed: "Matched automatically, check it",
  importSheet: (name: string) => `Import ${name}`,
  yes: "Yes",
  no: "No",
  fix: (field: string, row: number) => `${field}, row ${row}`,
  valueProblem: {
    required: "Missing",
    number: "Not a number",
    date: "Not a valid date",
    boolean: "Not a yes or no",
    choice: "Not in the list",
    cell: "Error in the Excel formula",
  } satisfies Record<ValueProblem, string>,
  problems: (count: number) =>
    count === 1
      ? "1 row has a problem and won't be imported until you fix it."
      : `${count} rows have problems and won't be imported until you fix them.`,
  repeated: (line: number, place: string) =>
    place ? `Already on row ${line} of ${place}` : `Already on row ${line}`,
  skipped: (count: number) =>
    count === 1 ? "1 row left out" : `${count} rows left out`,
  nextProblem: "Go to the next one",
  blocked: (file: string, names: string) =>
    `In ${file}, choose the column for: ${names}`,
  showFile: "Show",
  import: (count: number) =>
    count === 1 ? "Import 1 row" : `Import ${count} rows`,
  confirmTitle: (count: number) =>
    count === 1 ? "Import 1 row?" : `Import ${count} rows?`,
  confirmHint: "Check that each field comes from the right column.",
  field: "Field",
  fileColumn: "Column in the file",
  example: "Example",
  absentFields: (names: string) => `Not in the file: ${names}.`,
  goBack: "Go back",
  close: "Close",
  importing: "Importing…",
  imported: (count: number) =>
    count === 1 ? "1 row imported." : `${count} rows imported.`,
  importError: "The import didn't work. Try again.",
};

const it: typeof en = {
  drop: "Trascina qui i file, oppure clicca per sceglierli",
  addFiles: "Aggiungi file",
  formats:
    "Excel, CSV, TXT e ODS, anche più di uno insieme. Puoi anche incollare le celle copiate da Excel.",
  pasted: "Celle incollate",
  template: "Scarica un modello",
  templateFile: "modello.xlsx",
  templateError: "Non è stato possibile scaricare il modello.",
  reading: "Lettura del file…",
  remove: (name) => `Togli ${name}`,
  readProblem: {
    unsupported: "Questo file non si può leggere. Usa Excel, CSV, TXT o ODS.",
    protected: "Il file ha una password. Toglila e aggiungi di nuovo il file.",
    quotes:
      "Ci sono virgolette aperte e mai chiuse. Correggi il file e aggiungilo di nuovo.",
    empty: "Il file è vuoto.",
    tooLarge: "Il file supera i 20 MB.",
    tooManyRows: "Il file ha troppe righe. Dividilo in file più piccoli.",
  },
  required: "Dati richiesti",
  optional: "Dati facoltativi",
  typeHint: {
    text: "",
    number: "numero",
    date: "data",
    boolean: "sì o no",
  },
  inColumn: (column) => `colonna ${column}`,
  toCheck: (column) => `colonna ${column}, controlla`,
  missing: "scegli la colonna",
  absent: "non c'è nel file",
  howTo:
    "Sopra ogni colonna scegli che dato contiene. Togli la spunta alle righe che non vuoi importare. Se i nomi delle colonne sono in un'altra riga, clicca il suo numero.",
  column: (letters) => `Colonna ${letters}`,
  row: (line) => `Riga ${line}`,
  headerRow: "Qui ci sono i nomi delle colonne",
  noHeaderRow: "Non ci sono i nomi delle colonne",
  importRow: (line) => `Importa la riga ${line}`,
  importAll: "Importa tutte le righe",
  notImported: "Non importare",
  nowIn: (field, column) => `${field} (ora in ${column})`,
  guessed: "Abbinata in automatico, controllala",
  importSheet: (name) => `Importa ${name}`,
  yes: "Sì",
  no: "No",
  fix: (field, row) => `${field}, riga ${row}`,
  valueProblem: {
    required: "Manca",
    number: "Non è un numero",
    date: "Data non valida",
    boolean: "Non è un sì o un no",
    choice: "Non è nell'elenco",
    cell: "Errore nella formula di Excel",
  },
  problems: (count) =>
    count === 1
      ? "1 riga ha un problema e non verrà importata finché non la correggi."
      : `${count} righe hanno problemi e non verranno importate finché non le correggi.`,
  repeated: (line, place) =>
    place ? `È già alla riga ${line} di ${place}` : `È già alla riga ${line}`,
  skipped: (count) =>
    count === 1 ? "1 riga esclusa" : `${count} righe escluse`,
  nextProblem: "Vai alla prossima",
  blocked: (file, names) => `In ${file} scegli la colonna per: ${names}`,
  showFile: "Mostra",
  import: (count) =>
    count === 1 ? "Importa 1 riga" : `Importa ${count} righe`,
  confirmTitle: (count) =>
    count === 1 ? "Importare 1 riga?" : `Importare ${count} righe?`,
  confirmHint: "Controlla che ogni dato venga dalla colonna giusta.",
  field: "Dato",
  fileColumn: "Colonna del file",
  example: "Esempio",
  absentFields: (names) => `Non ci sono nel file: ${names}.`,
  goBack: "Torna indietro",
  close: "Chiudi",
  importing: "Importazione…",
  imported: (count) =>
    count === 1 ? "1 riga importata." : `${count} righe importate.`,
  importError: "L'importazione non è riuscita. Riprova.",
};

export const TEXT = { en, it };
export type DataImportText = typeof en;
