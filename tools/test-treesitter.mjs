import Parser from 'tree-sitter';
import CSharp from 'tree-sitter-c-sharp';

const parser = new Parser();
parser.setLanguage(CSharp);

const src = `
namespace Demo;

public enum ComparisonEnum
{
    Equal = 0,
    NotEqual = 1,
    LessThan = 2,
    LessThanOrEqual = 3,
    GreaterThan = 4,
    GreaterThanOrEqual = 5,
    TextStartsWith = 6,
    FullTextSearch = 7,
    NotContains = 8
}
`;

function findEnums(node, out = []) {
  if (node.type === 'enum_declaration') {
    const name = node.childForFieldName('name')?.text;
    const body = node.childForFieldName('body');

    const members = body
      ? body.namedChildren.filter((c) => c.type === 'enum_member_declaration').map((c) => c.childForFieldName('name')?.text)
      : [];

    out.push({ name, members });
  }

  for (const c of node.namedChildren) {
    findEnums(c, out);
  }

  return out;
}

const tree = parser.parse(src);
console.log(JSON.stringify(findEnums(tree.rootNode), null, 2));
