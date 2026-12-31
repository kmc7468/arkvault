import IconDescription from "~icons/material-symbols/description-rounded";
import IconTable from "~icons/material-symbols/table";

const SPREADSHEET_CONTENT_TYPES = [
  "application/vnd.ms-excel",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
];

export const getFileIcon = (contentType?: string) => {
  return contentType && SPREADSHEET_CONTENT_TYPES.includes(contentType)
    ? IconTable
    : IconDescription;
};
