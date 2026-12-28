import { readFileSync } from 'node:fs';
import { exampleImports, exampleLocalModules, exampleStylesheets } from './remarkExamples.mjs';

export default function exampleDependencyLoader(text) {
  for (const file of exampleImports(this.resourcePath, text)) {
    this.addDependency(file);
    const source = readFileSync(file, 'utf8');
    for (const sheet of exampleStylesheets(file, source)) this.addDependency(sheet);
    for (const module of exampleLocalModules(file, source)) this.addDependency(module);
  }
  return text;
}
