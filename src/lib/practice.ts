import { GRADES, type Grade } from "./exam/papers";

export const classSlug = (grade: Grade) => grade.label.toLowerCase().replaceAll(" ", "-");
export const classPath = (grade: Grade) => "/practice/" + classSlug(grade) + "-abacus-mock-test";
export function resolveGrade(value: unknown) {
  return GRADES.find((g) => g.id === value || classSlug(g) === value || classPath(g).slice(10) === value);
}
