import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import {
  DataImport,
  type DataImportField,
  type DataImportProps,
  type DataImportRow,
} from "./DataImport";

const fields: DataImportField[] = [
  {
    key: "code",
    label: "Employee code",
    required: true,
    unique: true,
    aliases: ["Code", "ID"],
  },
  {
    key: "surname",
    label: "Surname",
    required: true,
    aliases: ["Last name", "Family name"],
  },
  { key: "name", label: "Name", required: true, aliases: ["First name"] },
  { key: "email", label: "Email", aliases: ["E-mail"] },
  { key: "hireDate", label: "Hire date", type: "date", aliases: ["Hired on"] },
  {
    key: "contract",
    label: "Contract",
    type: "choice",
    options: [
      { value: "PERMANENT", label: "Permanent" },
      { value: "FIXED_TERM", label: "Fixed term" },
      { value: "INTERNSHIP", label: "Internship", aliases: ["Intern"] },
    ],
  },
  { key: "hours", label: "Hours left", type: "number", aliases: ["Balance"] },
  { key: "active", label: "Active", type: "boolean" },
];

const italianFields: DataImportField[] = [
  {
    key: "code",
    label: "Matricola",
    required: true,
    unique: true,
    aliases: ["Codice dipendente"],
  },
  { key: "surname", label: "Cognome", required: true },
  { key: "name", label: "Nome", required: true },
  { key: "email", label: "Email", aliases: ["E-mail", "Posta elettronica"] },
  {
    key: "hireDate",
    label: "Data assunzione",
    type: "date",
    aliases: ["Assunto il"],
  },
  {
    key: "contract",
    label: "Contratto",
    type: "choice",
    options: [
      { value: "PERMANENT", label: "Indeterminato" },
      { value: "FIXED_TERM", label: "Determinato" },
      { value: "INTERNSHIP", label: "Stage", aliases: ["Tirocinio"] },
    ],
  },
  {
    key: "hours",
    label: "Ore residue",
    type: "number",
    aliases: ["Banca ore", "Residuo"],
  },
  { key: "active", label: "Attivo", type: "boolean" },
];

const delay = () => new Promise<void>((resolve) => setTimeout(resolve, 800));

const save: DataImportProps["onImport"] = () => delay();

/** The component, with what it gave to the app below it. */
const WithResult = ({ onImport, ...props }: DataImportProps) => {
  const [rows, setRows] = React.useState<DataImportRow[]>([]);
  return (
    <>
      <DataImport
        {...props}
        onImport={async (imported) => {
          const problems = await onImport(imported);
          if (!problems?.length) setRows(imported);
          return problems;
        }}
      />
      {rows.length > 0 && (
        <pre style={{ marginTop: 24, fontSize: 12, overflowX: "auto" }}>
          {JSON.stringify(rows.slice(0, 5), null, 2)}
        </pre>
      )}
    </>
  );
};

const meta = {
  title: "Components/DataImport",
  component: DataImport,
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component:
          "Imports rows from any spreadsheet or text file (xlsx, xls, xlsm, xlsb, ods, csv, tsv, txt), several at once. The app declares its fields; the component finds the columns whatever their names and order, shows the data before saving it and lets the person correct it in place. Spreadsheets need the optional peer dependency `@e965/xlsx`.",
      },
    },
  },
  tags: ["autodocs"],
  argTypes: {
    fields: { control: false },
    maxRows: {
      control: "number",
      table: { defaultValue: { summary: "5000" } },
    },
    lang: { control: "inline-radio", options: ["en", "it"] },
  },
  args: { fields, onImport: save, lang: "en" },
  render: (args) => <WithResult {...args} />,
} satisfies Meta<typeof DataImport>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Italian: Story = { args: { lang: "it", fields: italianFields } };

/** `onImport` returns the problems found while saving: they appear on their rows. */
export const RefusedByTheApp: Story = {
  args: {
    onImport: async (rows) => {
      await delay();
      return rows
        .filter(({ values }) => values.code === "1001")
        .map(({ id }) => ({
          rowId: id,
          field: "code",
          message: "This code already exists",
        }));
    },
  },
};
