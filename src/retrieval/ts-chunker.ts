import Parser from 'tree-sitter';
import TSLangs from 'tree-sitter-typescript';

export type Chunk = {
  symbol: string;
  startLine: number;
  endLine: number;
  body: string;
};

const parser = new Parser();
parser.setLanguage((TSLangs as any).typescript);

const CHUNK_TYPES = new Set([
  'class_declaration',
  'method_definition',
  'public_field_declaration',
  'function_declaration',
  'interface_declaration',
  'type_alias_declaration',
  'enum_declaration',
]);

export function chunkTs(source: string): Chunk[] {
  const out: Chunk[] = [];
  const walk = (node: any, className?: string) => {
    if (CHUNK_TYPES.has(node.type)) {
      const name = node.childForFieldName('name')?.text ?? '(anonymous)';
      const symbol = node.type === 'class_declaration' ? name : `${className ?? ''}.${name}`;

      out.push({
        symbol,
        startLine: node.startPosition.row + 1,
        endLine: node.endPosition.row + 1,
        body: node.text,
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
