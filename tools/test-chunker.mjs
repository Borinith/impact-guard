import { readFile } from 'node:fs/promises';
import Parser from 'tree-sitter';
import TSLangs from 'tree-sitter-typescript';

const parser = new Parser();
parser.setLanguage(TSLangs.typescript);

const TYPES = new Set([
  'class_declaration',
  'method_definition',
  'public_field_declaration',
  'function_declaration',
  'interface_declaration',
  'type_alias_declaration',
  'enum_declaration'
]);

function chunkTs(source) {
  const out = [];
  const walk = (node, className) => {
    if (TYPES.has(node.type)) {
      const name = node.childForFieldName('name')?.text ?? '(anonymous)';
      const symbol = className && node.type !== 'class_declaration' ? `${className}.${name}` : name;

      out.push({
        symbol,
        startLine: node.startPosition.row + 1,
        endLine: node.endPosition.row + 1
      });

      if (node.type === 'class_declaration') {
        for (const c of node.namedChildren) {
          walk(c, name);
        }

        return;
      }
      if (node.type === 'interface_declaration') {
        return;
      }
    }
    for (const c of node.namedChildren) {
      walk(c, className);
    }
  };

  walk(parser.parse(source).rootNode);

  return out;
}

const path = process.argv[2];
console.log(JSON.stringify(chunkTs(await readFile(path, 'utf8')), null, 2));
