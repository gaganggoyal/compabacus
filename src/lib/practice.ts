import { GRADES, type Grade } from "./exam/papers";

export const classSlug = (grade: Grade) => grade.label.toLowerCase().replaceAll(" ", "-");
export const mockSlug = (grade: Grade) => classSlug(grade) + "-abacus-mock-test";
export const classPath = (grade: Grade) => "/practice/" + mockSlug(grade);
export function resolveGrade(value: unknown) {
  return GRADES.find((g) => g.id === value || classSlug(g) === value || mockSlug(g) === value);
}
