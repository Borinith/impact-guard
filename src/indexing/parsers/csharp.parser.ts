import Parser from 'tree-sitter';
import CSharp from 'tree-sitter-c-sharp';

export type EnumDef = { name: string; members: string[] };

const parser = new Parser();
parser.setLanguage(CSharp);

function walk(node: any, out: EnumDef[]): void {
  if (node.type === 'enum_declaration') {
    const name = node.childForFieldName('name')?.text;
    const body = node.childForFieldName('body');

    if (name && body) {
      out.push({
        name,
        members: body.namedChildren
          .filter((c: any) => c.type === 'enum_member_declaration')
          .map((c: any) => c.childForFieldName('name')?.text)
          .filter(Boolean)
      });
    }
  }

  for (const c of node.namedChildren) {
    walk(c, out);
  }
}

export function extractEnums(source: string): EnumDef[] {
  const out: EnumDef[] = [];
  walk(parser.parse(source).rootNode, out);
  return out;
}
