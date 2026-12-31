import { readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import ts from 'typescript';
import { expect, test } from 'vitest';

test('business modules do not import routes, presentation or privileged adapters', () => {
  const sourceRoot = resolve('src');
  const moduleRoot = resolve(sourceRoot, 'modules');
  const protectedPath = /^(?:app|ui|components|lib\/(?:db|identity|supabase))(?:\/|$)/;
  const frameworkImport = /^(?:next|react|react-dom|server-only|@supabase|@clerk)(?:\/|$)/;
  const violations: string[] = [];

  for (const entry of readdirSync(moduleRoot, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.tsx?$/.test(entry.name)) continue;
    const file = resolve(entry.parentPath, entry.name);
    const { importedFiles } = ts.preProcessFile(readFileSync(file, 'utf8'), true, true);
    for (const { fileName } of importedFiles) {
      const path = fileName.startsWith('@/') ? fileName.slice(2)
        : fileName.startsWith('.') ? relative(sourceRoot, resolve(dirname(file), fileName)).replaceAll('\\', '/')
        : '';
      if (protectedPath.test(path) || frameworkImport.test(fileName)) {
        violations.push(`${relative(sourceRoot, file)} imports ${fileName}`);
      }
    }
  }

  expect(violations).toEqual([]);
});
