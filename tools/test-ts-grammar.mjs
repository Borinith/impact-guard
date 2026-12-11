import Parser from 'tree-sitter';
import TSLangs from 'tree-sitter-typescript';

const parser = new Parser();
parser.setLanguage(TSLangs.typescript);

const src = `
export class MedicineForm {
  onSubmit() {
    const payload = { ...this.form.value };
    this.api.create(payload).subscribe();
  }
}
`;

const tree = parser.parse(src);
console.log(tree.rootNode.toString());
