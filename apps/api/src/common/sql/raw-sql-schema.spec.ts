import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as ts from 'typescript';

const SRC = join(__dirname, '..', '..');
const SCHEMA = join(SRC, '..', 'prisma', 'schema.prisma');

const RAW_TAGS = ['$queryRaw', '$executeRaw', 'Prisma.sql'];
const RAW_CALLS = ['Prisma.raw', '$queryRawUnsafe', '$executeRawUnsafe'];

const SQL_WORDS = new Set([
  'select',
  'skip',
  'lateral',
  'only',
  'unnest',
  'generate_series',
  'jsonb_array_elements',
  'jsonb_to_recordset',
  'json_array_elements',
  'values',
  'set',
  'excluded',
]);
const SYSTEM_NAMES = new Set([
  'c',
  'pg_catalog',
  'public',
  'information_schema',
]);

type SchemaCatalog = {
  tables: Set<string>;
  columns: Set<string>;
  types: Set<string>;
};

function loadSchema(): SchemaCatalog {
  const text = readFileSync(SCHEMA, 'utf8');
  const tables = new Set<string>();
  const columns = new Set<string>();
  const types = new Set<string>();
  const block = /^(model|enum)\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
  for (const match of text.matchAll(block)) {
    const [, kind, name, body] = match;
    if (kind === 'enum') {
      types.add(name);
      continue;
    }
    const mapped = /@@map\("([^"]+)"\)/.exec(body);
    tables.add(mapped ? mapped[1] : name);
    for (const line of body.split('\n')) {
      const field = /^\s+(\w+)\s+\S+/.exec(line);
      if (
        !field ||
        line.trim().startsWith('@@') ||
        line.trim().startsWith('//')
      )
        continue;
      const column = /@map\("([^"]+)"\)/.exec(line);
      columns.add(column ? column[1] : field[1]);
    }
  }
  return { tables, columns, types };
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

type RawSql = { file: string; line: number; text: string };

function templateText(template: ts.TemplateLiteral): string {
  if (ts.isNoSubstitutionTemplateLiteral(template)) return template.text;
  return [
    template.head.text,
    ...template.templateSpans.map((span) => span.literal.text),
  ].join(' ?param? ');
}

function rawSqlIn(file: string): RawSql[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const found: RawSql[] = [];
  const lineOf = (node: ts.Node) =>
    source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const visit = (node: ts.Node) => {
    if (ts.isTaggedTemplateExpression(node)) {
      const tag = node.tag.getText(source);
      if (RAW_TAGS.some((name) => tag === name || tag.endsWith(`.${name}`))) {
        found.push({
          file,
          line: lineOf(node),
          text: templateText(node.template),
        });
      }
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(source);
      const [first] = node.arguments;
      if (
        RAW_CALLS.some(
          (name) => callee === name || callee.endsWith(`.${name}`),
        ) &&
        first &&
        (ts.isStringLiteral(first) ||
          ts.isNoSubstitutionTemplateLiteral(first) ||
          ts.isTemplateExpression(first))
      ) {
        const text = ts.isStringLiteral(first)
          ? first.text
          : templateText(first);
        found.push({ file, line: lineOf(node), text });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function stripLiterals(sql: string): string {
  return sql.replace(/'(?:[^']|'')*'/g, "''").replace(/--[^\n]*/g, ' ');
}

function unquote(name: string): string {
  return name.replace(/^"|"$/g, '');
}

type Problem = { where: string; kind: string; name: string };

function checkSql(raw: RawSql, catalog: SchemaCatalog): Problem[] {
  const sql = stripLiterals(raw.text);
  const where = `${relative(SRC, raw.file).replace(/\\/g, '/')}:${raw.line}`;
  const problems: Problem[] = [];

  const aliases = new Set<string>();
  for (const match of sql.matchAll(
    /\bAS\s+(?:MATERIALIZED\s+)?("?[A-Za-z_]\w*"?)/gi,
  )) {
    aliases.add(unquote(match[1]).toLowerCase());
  }
  for (const match of sql.matchAll(
    /(?:\bWITH|,)\s*(?:RECURSIVE\s+)?("?[A-Za-z_]\w*"?)\s+AS\s*\(/gi,
  )) {
    aliases.add(unquote(match[1]).toLowerCase());
  }

  const relationNames: string[] = [];
  for (const match of sql.matchAll(
    /\b(?:FROM|JOIN|UPDATE|INTO)\s+("?[A-Za-z_]\w*"?)(\s*\()?/gi,
  )) {
    if (match[2]) continue;
    relationNames.push(unquote(match[1]));
  }
  const leading =
    /^\s*("?[a-z_]\w*"?)\s+[a-z_]\w*\s+(?:LEFT|RIGHT|INNER|FULL|CROSS|JOIN)\b/i.exec(
      sql,
    );
  if (leading) relationNames.push(unquote(leading[1]));

  for (const name of relationNames) {
    const lower = name.toLowerCase();
    if (SQL_WORDS.has(lower) || aliases.has(lower) || name === '?param?')
      continue;
    if (!catalog.tables.has(name))
      problems.push({ where, kind: 'tabla', name });
  }

  for (const match of sql.matchAll(
    /\b([A-Za-z_]\w*)\.("?[A-Za-z_]\w*"?)(\s*\()?/g,
  )) {
    const [, qualifier, rawColumn, call] = match;
    if (call || SYSTEM_NAMES.has(qualifier.toLowerCase())) continue;
    const column = unquote(rawColumn);
    if (column === '*' || aliases.has(column.toLowerCase())) continue;
    if (!catalog.columns.has(column))
      problems.push({ where, kind: 'columna', name: `${qualifier}.${column}` });
  }

  const bare = sql
    .replace(/"[^"]*"/g, ' ')
    .replace(/\b[A-Za-z_]\w*\.[A-Za-z_]\w*/g, ' ');
  for (const match of bare.matchAll(
    /\b([a-z][a-z0-9]*_[a-z0-9_]+)\b(\s*\()?/g,
  )) {
    const [, name, call] = match;
    if (
      call ||
      aliases.has(name) ||
      SQL_WORDS.has(name) ||
      relationNames.includes(name)
    )
      continue;
    if (!catalog.columns.has(name) && !catalog.tables.has(name)) {
      problems.push({ where, kind: 'columna', name });
    }
  }

  for (const match of sql.matchAll(/"([^"]+)"/g)) {
    const name = match[1];
    if (SYSTEM_NAMES.has(name.toLowerCase()) || aliases.has(name.toLowerCase()))
      continue;
    if (
      !catalog.tables.has(name) &&
      !catalog.columns.has(name) &&
      !catalog.types.has(name)
    ) {
      problems.push({ where, kind: 'nombre entre comillas', name });
    }
  }
  return problems;
}

describe('SQL escrito a mano contra schema.prisma (F1.6)', () => {
  const catalog = loadSchema();
  const raws = sourceFiles(SRC).flatMap(rawSqlIn);

  it('encuentra las consultas escritas a mano', () => {
    const files = new Set(raws.map((raw) => raw.file));
    expect(files.size).toBeGreaterThanOrEqual(10);
    expect(raws.length).toBeGreaterThanOrEqual(50);
  });

  it('cada tabla, columna y tipo que nombran existe en el schema', () => {
    const problems = raws.flatMap((raw) => checkSql(raw, catalog));
    expect(problems.map((p) => `${p.where} · ${p.kind} ${p.name}`)).toEqual([]);
  });

  it('detecta una tabla que no existe', () => {
    const fake: RawSql = {
      file: join(SRC, 'fake.ts'),
      line: 1,
      text: 'SELECT x.id FROM tabla_que_no_existe x',
    };
    expect(checkSql(fake, catalog)).toEqual([
      expect.objectContaining({ kind: 'tabla', name: 'tabla_que_no_existe' }),
    ]);
  });

  it('detecta una columna o un tipo que no existen', () => {
    const fake: RawSql = {
      file: join(SRC, 'fake.ts'),
      line: 1,
      text: `SELECT v.columna_vieja FROM vehicles v WHERE v.status = 'X'::"TipoQueNoExiste"`,
    };
    expect(checkSql(fake, catalog).map((p) => p.name)).toEqual([
      'v.columna_vieja',
      'TipoQueNoExiste',
    ]);
  });
});
