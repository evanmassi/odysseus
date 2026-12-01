export class WorkbenchFileError extends Error {}

type SchemaCheck<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: { issues: readonly { path: readonly PropertyKey[]; message: string }[] };
    };

interface WorkbenchFileKind<T> {
  kind: string;
  format: string;
  version: number;
  schema: { safeParse: (data: unknown) => SchemaCheck<T> };
}

const isRecord = (data: unknown): data is Record<string, unknown> =>
  typeof data === 'object' && data !== null;

export function readWorkbenchFile<T>(
  text: string,
  { kind, format, version, schema }: WorkbenchFileKind<T>
): T {
  const notThisKind = `This isn't a workbench ${kind} file.`;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new WorkbenchFileError(notThisKind);
  }
  if (!isRecord(data) || data['format'] !== format) throw new WorkbenchFileError(notThisKind);
  if (data['version'] !== version) {
    throw new WorkbenchFileError(
      `This ${kind} was saved by a different version of the workbench and can't be opened.`
    );
  }
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new WorkbenchFileError(
      `This ${kind} file is damaged at ${issue.path.map(String).join('.')}: ${issue.message}`
    );
  }
  return result.data;
}

export const workbenchFileText = (file: object) => `${JSON.stringify(file, null, 2)}\n`;
